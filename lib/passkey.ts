import { sql } from '@/lib/db'
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type RegistrationResponseJSON,
  type AuthenticationResponseJSON,
  type AuthenticatorTransportFuture,
} from '@simplewebauthn/server'
import { v4 as uuidv4 } from 'uuid'

// Configuration
const rpName = 'DermaSpace'

export function getAppUrl(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
  ]
  for (const raw of candidates) {
    if (!raw || !raw.trim()) continue
    try {
      return new URL(raw.trim()).origin
    } catch {
      /* malformed env URL — try next candidate */
    }
  }
  return 'http://localhost:3000'
}

function getWebAuthnRpConfig(): { rpID: string; expectedOrigins: string[] } {
  const baseUrl = getAppUrl()
  let baseHostname = 'localhost'
  try {
    baseHostname = new URL(baseUrl).hostname.replace(/^www\./, '')
  } catch {
    baseHostname = 'localhost'
  }
  const rpID = baseHostname

  const origins = new Set<string>()
  if (baseHostname === 'localhost' || baseHostname === '127.0.0.1') {
    origins.add(baseUrl)
    origins.add('http://localhost:3000')
    origins.add('http://localhost:3001')
  } else {
    origins.add(`https://${baseHostname}`)
    origins.add(`https://www.${baseHostname}`)
  }

  for (const extra of [process.env.NEXT_PUBLIC_APP_URL, process.env.NEXT_PUBLIC_SITE_URL, process.env.APP_URL]) {
    if (!extra) continue
    try {
      origins.add(new URL(extra.trim()).origin)
    } catch {
      /* ignore */
    }
  }

  return { rpID, expectedOrigins: Array.from(origins) }
}

export interface PasskeyCredential {
  id: string
  user_id: string
  credential_id: string
  public_key: string
  counter: number
  name: string
  transports: string[] | null
  created_at: Date
  last_used_at: Date | null
}

// Generate registration options for a user
export async function generatePasskeyRegistrationOptions(
  userId: string,
  userEmail: string,
  userName: string,
) {
  const { rpID } = getWebAuthnRpConfig()

  // Get existing passkeys for the user to exclude them
  const existingCredentials = await sql`
    SELECT credential_id, transports FROM passkey_credentials WHERE user_id = ${userId}
  `

  // @simplewebauthn/server v13 expects Base64URLString for excludeCredentials[].id
  const excludeCredentials = existingCredentials.map((cred) => ({
    id: String(cred.credential_id),
    transports: Array.isArray(cred.transports)
      ? (cred.transports as AuthenticatorTransportFuture[])
      : undefined,
  }))

  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userID: new Uint8Array(new TextEncoder().encode(userId)),
    userName: userEmail,
    userDisplayName: userName,
    attestationType: 'none',
    excludeCredentials,
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'preferred',
    },
  })

  // Store the challenge temporarily (expires in 5 minutes)
  const regChallengeId = uuidv4()
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000)
  await sql`
    INSERT INTO passkey_challenges (id, user_id, challenge, expires_at)
    VALUES (${regChallengeId}, ${userId}, ${options.challenge}, ${expiresAt})
    ON CONFLICT (id) DO UPDATE SET challenge = ${options.challenge}, expires_at = ${expiresAt}
  `

  return options
}

// Verify and save the registration response
export async function verifyPasskeyRegistration(
  userId: string,
  response: RegistrationResponseJSON,
  deviceName: string = 'My Passkey',
): Promise<{ success: boolean; error?: string }> {
  try {
    const { rpID, expectedOrigins } = getWebAuthnRpConfig()

    // Get the most recent unexpired challenge for this user
    const challenges = await sql`
      SELECT challenge FROM passkey_challenges 
      WHERE user_id = ${userId} AND expires_at > NOW()
      ORDER BY expires_at DESC
      LIMIT 1
    `

    if (challenges.length === 0) {
      return { success: false, error: 'Challenge expired. Please try again.' }
    }

    const expectedChallenge = String(challenges[0].challenge)

    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge,
      expectedOrigin: expectedOrigins,
      expectedRPID: rpID,
      requireUserVerification: false,
    })

    if (!verification.verified || !verification.registrationInfo) {
      return { success: false, error: 'Verification failed' }
    }

    const { credential, credentialDeviceType, credentialBackedUp } =
      verification.registrationInfo

    const credentialIdBase64url = credential.id || response.id
    const publicKeyBase64url = Buffer.from(credential.publicKey).toString('base64url')

    const id = uuidv4()
    const transportsArray = response.response.transports || []
    await sql`
      INSERT INTO passkey_credentials (
        id, user_id, credential_id, public_key, counter, name, transports, device_type, backed_up
      )
      VALUES (
        ${id},
        ${userId},
        ${credentialIdBase64url},
        ${publicKeyBase64url},
        ${credential.counter},
        ${deviceName},
        ${transportsArray},
        ${credentialDeviceType},
        ${credentialBackedUp}
      )
    `

    // Clean up the challenge
    await sql`DELETE FROM passkey_challenges WHERE user_id = ${userId}`

    // Fire off a security confirmation email — best-effort
    try {
      const users = await sql`
        SELECT email, first_name FROM users WHERE id = ${userId} LIMIT 1
      `
      const account = users[0]
      if (account?.email) {
        const { sendPasskeyAddedEmail } = await import('@/lib/email')
        void sendPasskeyAddedEmail({
          email: account.email,
          firstName: account.first_name || 'there',
          passkeyName: deviceName,
          createdAt: new Date(),
        }).catch((err) => {
          console.error('[Passkey] confirmation email failed:', err)
        })
      }
    } catch (emailErr) {
      console.error('[Passkey] could not queue confirmation email:', emailErr)
    }

    return { success: true }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Failed to register passkey'
    return { success: false, error: errorMessage }
  }
}

// Generate authentication options (for login)
export async function generatePasskeyAuthOptions(email?: string) {
  const { rpID } = getWebAuthnRpConfig()
  let allowCredentials: {
    id: string
    transports?: AuthenticatorTransportFuture[]
  }[] = []
  let userId: string | null = null

  if (email && email.trim()) {
    const identifier = email.trim()
    const users = await sql`
      SELECT id FROM users
      WHERE LOWER(email) = LOWER(${identifier})
         OR LOWER(username) = LOWER(${identifier})
      LIMIT 1
    `
    if (users.length > 0) {
      userId = String(users[0].id)
      const credentials = await sql`
        SELECT credential_id, transports FROM passkey_credentials WHERE user_id = ${userId}
      `
      // @simplewebauthn/server v13 expects Base64URLString for allowCredentials[].id
      allowCredentials = credentials.map((cred) => ({
        id: String(cred.credential_id),
        transports: Array.isArray(cred.transports)
          ? (cred.transports as AuthenticatorTransportFuture[])
          : undefined,
      }))
    }
  }

  const options = await generateAuthenticationOptions({
    rpID,
    allowCredentials: allowCredentials.length > 0 ? allowCredentials : undefined,
    userVerification: 'preferred',
  })

  // Always use a unique session ID for the challenge
  const sessionId = uuidv4()
  const challengeId = uuidv4()
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000)

  await sql`
    INSERT INTO passkey_challenges (id, user_id, challenge, expires_at)
    VALUES (${challengeId}, ${sessionId}, ${options.challenge}, ${expiresAt})
  `

  // If we know the user, also store with their ID for backup matching
  if (userId) {
    const userChallengeId = uuidv4()
    await sql`
      INSERT INTO passkey_challenges (id, user_id, challenge, expires_at)
      VALUES (${userChallengeId}, ${userId}, ${options.challenge}, ${expiresAt})
      ON CONFLICT (id) DO UPDATE SET challenge = ${options.challenge}, expires_at = ${expiresAt}
    `
  }

  return { options, challengeId: sessionId }
}

// Verify authentication response
export async function verifyPasskeyAuth(
  challengeId: string,
  response: AuthenticationResponseJSON,
): Promise<{ success: boolean; userId?: string; error?: string }> {
  try {
    const { rpID, expectedOrigins } = getWebAuthnRpConfig()
    const credentialId = response.id

    // Try exact match first
    let credentials = await sql`
      SELECT * FROM passkey_credentials WHERE credential_id = ${credentialId}
    `

    // If not found, the stored credential might be double-encoded
    if (credentials.length === 0) {
      const doubleEncodedId = Buffer.from(credentialId).toString('base64url')
      credentials = await sql`
        SELECT * FROM passkey_credentials WHERE credential_id = ${doubleEncodedId}
      `

      if (credentials.length > 0) {
        await sql`
          UPDATE passkey_credentials 
          SET credential_id = ${credentialId}
          WHERE id = ${credentials[0].id}
        `
        credentials[0].credential_id = credentialId
      }
    }

    // If not found, try with rawId as fallback
    if (credentials.length === 0 && response.rawId && response.rawId !== response.id) {
      credentials = await sql`
        SELECT * FROM passkey_credentials WHERE credential_id = ${response.rawId}
      `
    }

    if (credentials.length === 0) {
      return {
        success: false,
        error:
          'Passkey not found. Please try signing in with your password and re-register your passkey.',
      }
    }

    const credential = credentials[0]

    // Now get the challenge - try session ID first, then user ID
    let challenges = await sql`
      SELECT challenge FROM passkey_challenges 
      WHERE user_id = ${challengeId} AND expires_at > NOW()
      ORDER BY expires_at DESC
      LIMIT 1
    `

    if (challenges.length === 0) {
      challenges = await sql`
        SELECT challenge FROM passkey_challenges 
        WHERE user_id = ${credential.user_id} AND expires_at > NOW()
        ORDER BY expires_at DESC
        LIMIT 1
      `
    }

    if (challenges.length === 0) {
      return { success: false, error: 'Challenge expired. Please try again.' }
    }

    const expectedChallenge = String(challenges[0].challenge)

    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: expectedOrigins,
      expectedRPID: rpID,
      requireUserVerification: false,
      credential: {
        id: String(credential.credential_id),
        publicKey: new Uint8Array(
          Buffer.from(String(credential.public_key), 'base64url'),
        ),
        counter: Number(credential.counter) || 0,
        transports: Array.isArray(credential.transports)
          ? (credential.transports as AuthenticatorTransportFuture[])
          : undefined,
      },
    })

    if (!verification.verified) {
      return {
        success: false,
        error: 'Authentication failed. The passkey verification was unsuccessful.',
      }
    }

    // Update counter and last used
    await sql`
      UPDATE passkey_credentials 
      SET counter = ${verification.authenticationInfo.newCounter}, last_used_at = NOW()
      WHERE id = ${credential.id}
    `

    // Clean up challenges (both session ID and user ID)
    await sql`
      DELETE FROM passkey_challenges WHERE user_id = ${challengeId} OR user_id = ${credential.user_id}
    `

    // Return userId (suspended-user handling with appeal token is performed by the route handler)
    const users = await sql`SELECT id FROM users WHERE id = ${credential.user_id} LIMIT 1`
    if (users.length === 0) {
      return { success: false, error: 'Account not found' }
    }

    return { success: true, userId: String(credential.user_id) }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'

    if (errorMessage.includes('origin')) {
      return {
        success: false,
        error: 'Origin mismatch. Please ensure you are on the correct domain.',
      }
    }
    if (errorMessage.includes('rpID') || errorMessage.includes('RP ID')) {
      return {
        success: false,
        error: 'Domain mismatch. The passkey may have been created on a different domain.',
      }
    }
    if (errorMessage.includes('challenge')) {
      return {
        success: false,
        error: 'Challenge verification failed. Please try again.',
      }
    }

    return {
      success: false,
      error: 'Authentication failed. Please try signing in with your password.',
    }
  }
}

// Get user's passkeys
export async function getUserPasskeys(userId: string): Promise<PasskeyCredential[]> {
  const passkeys = await sql`
    SELECT id, user_id, credential_id, name, created_at, last_used_at
    FROM passkey_credentials
    WHERE user_id = ${userId}
    ORDER BY created_at DESC
  `
  return passkeys as PasskeyCredential[]
}

// Delete a passkey
export async function deletePasskey(userId: string, passkeyId: string): Promise<boolean> {
  const result = await sql`
    DELETE FROM passkey_credentials 
    WHERE id = ${passkeyId} AND user_id = ${userId}
    RETURNING id
  `
  return result.length > 0
}

// Rename a passkey
export async function renamePasskey(
  userId: string,
  passkeyId: string,
  newName: string,
): Promise<boolean> {
  const result = await sql`
    UPDATE passkey_credentials 
    SET name = ${newName.trim()}
    WHERE id = ${passkeyId} AND user_id = ${userId}
    RETURNING id
  `
  return result.length > 0
}

export const updatePasskeyName = renamePasskey

// Check if user has any passkeys
export async function hasPasskeys(userId: string): Promise<boolean> {
  const result = await sql`
    SELECT COUNT(*) as count FROM passkey_credentials WHERE user_id = ${userId}
  `
  return parseInt(String(result[0]?.count ?? '0'), 10) > 0
}
