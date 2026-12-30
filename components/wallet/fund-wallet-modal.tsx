'use client'

import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Plus, Minus, Loader2, AlertCircle } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { DEFAULT_FUND_AMOUNT } from '@/lib/wallet-ui'
import { BrandButterfly } from '@/components/shared/brand-butterfly'

interface FundWalletModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentBalance: number
  defaultAmount?: number
}

const PRESET_AMOUNTS = [5000, 10000, 20000, 50000, 100000]

export function FundWalletModal({
  open,
  onOpenChange,
  currentBalance,
  defaultAmount = DEFAULT_FUND_AMOUNT,
}: FundWalletModalProps) {
  const [amount, setAmount] = useState(defaultAmount)
  const [customAmount, setCustomAmount] = useState('')
  const [isCustom, setIsCustom] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Reset state when modal opens
  useEffect(() => {
    if (open) {
      setAmount(defaultAmount)
      setCustomAmount('')
      setIsCustom(!PRESET_AMOUNTS.includes(defaultAmount))
      setError(null)
    }
  }, [open, defaultAmount])
  
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value)
  }
  
  const handlePresetSelect = (presetAmount: number) => {
    setAmount(presetAmount)
    setIsCustom(false)
    setCustomAmount('')
    setError(null)
  }
  
  const handleCustomAmountChange = (value: string) => {
    const numValue = parseInt(value.replace(/\D/g, ''), 10)
    setCustomAmount(value)
    if (!isNaN(numValue)) {
      setAmount(numValue)
    }
    setIsCustom(true)
    setError(null)
  }
  
  const adjustAmount = (delta: number) => {
    const newAmount = Math.max(100, amount + delta)
    setAmount(newAmount)
    setIsCustom(true)
    setCustomAmount(newAmount.toString())
    setError(null)
  }
  
  const handleFundWallet = async () => {
    if (amount < 100) {
      setError('Minimum amount is N100')
      return
    }
    
    if (amount > 10000000) {
      setError('Maximum amount is N10,000,000')
      return
    }
    
    setIsLoading(true)
    setError(null)
    
    try {
      const response = await fetch('/api/wallet/fund', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
      })
      
      const data = await response.json()
      
      if (data.success && data.authorization_url) {
        // Redirect to Paystack
        window.location.href = data.authorization_url
      } else {
        setError(data.error || 'Failed to initialize payment')
      }
    } catch (err) {
      setError('An unexpected error occurred')
    } finally {
      setIsLoading(false)
    }
  }
  
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto rounded-3xl border-0 p-0 shadow-none sm:max-w-md">
        <DialogHeader className="relative gap-0 overflow-hidden bg-derma-100 px-5 pb-6 pt-5 text-left sm:px-6">
          <BrandButterfly className="pointer-events-none absolute -bottom-8 -right-3 h-36 w-36 rotate-6 text-derma-200" />
          <DialogTitle className="relative pr-8 text-lg font-semibold text-gray-900">
            Add money
          </DialogTitle>
          <DialogDescription className="relative mt-0.5 pr-8 text-sm text-gray-600">
            To your Dermaspace wallet
          </DialogDescription>
          <p
            className="relative mt-5 text-4xl font-semibold leading-tight tracking-tight tabular-nums text-[#7B2D8E] [overflow-wrap:anywhere]"
            aria-live="polite"
          >
            {formatCurrency(amount)}
          </p>
        </DialogHeader>

        <div className="space-y-5 px-5 pb-6 pt-5 sm:px-6">
          <div className="space-y-3">
            <p id="fund-amount-label" className="text-sm font-medium text-gray-900">
              Choose an amount
            </p>
            <div className="grid grid-cols-3 gap-2" role="group" aria-labelledby="fund-amount-label">
              {PRESET_AMOUNTS.map((preset) => (
                <AmountButton
                  key={preset}
                  selected={amount === preset && !isCustom}
                  onClick={() => handlePresetSelect(preset)}
                >
                  {formatCurrency(preset)}
                </AmountButton>
              ))}
              <AmountButton selected={isCustom} onClick={() => setIsCustom(true)}>
                Custom
              </AmountButton>
            </div>

            {isCustom && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-2"
              >
                <div className="flex items-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Take off ₦1,000"
                    className="h-12 w-12 rounded-full bg-derma-100 text-[#7B2D8E] hover:bg-derma-200 hover:text-[#7B2D8E]"
                    onClick={() => adjustAmount(-1000)}
                    disabled={amount <= 100}
                  >
                    <Minus className="h-4 w-4" />
                  </Button>
                  <div className="relative flex-1">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600">₦</span>
                    <Input
                      type="text"
                      inputMode="numeric"
                      aria-label="Custom amount in naira"
                      value={customAmount || amount.toString()}
                      onChange={(e) => handleCustomAmountChange(e.target.value)}
                      className="h-12 rounded-full border-derma-300 px-9 text-center text-lg font-semibold shadow-none md:text-lg"
                      placeholder="Enter amount"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Add ₦1,000"
                    className="h-12 w-12 rounded-full bg-derma-100 text-[#7B2D8E] hover:bg-derma-200 hover:text-[#7B2D8E]"
                    onClick={() => adjustAmount(1000)}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
                <p className="text-center text-xs text-gray-600">
                  From ₦100 to ₦10,000,000
                </p>
              </motion.div>
            )}
          </div>

          <dl className="space-y-2.5 border-t border-gray-100 pt-4 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-gray-600">Balance now</dt>
              <dd className="font-medium tabular-nums text-gray-900">{formatCurrency(currentBalance)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-gray-600">Balance after</dt>
              <dd className="font-semibold tabular-nums text-[#7B2D8E]">
                {formatCurrency(currentBalance + amount)}
              </dd>
            </div>
          </dl>

          {error && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-2 rounded-2xl bg-derma-100 p-3.5 text-sm font-semibold text-derma-900"
            >
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {error}
            </motion.div>
          )}

          <Button
            onClick={handleFundWallet}
            disabled={isLoading || amount < 100}
            className="h-12 w-full gap-2 rounded-full bg-[#7B2D8E] text-sm font-semibold text-white shadow-none hover:bg-derma-800"
            size="lg"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Processing...
              </>
            ) : (
              <>Add {formatCurrency(amount)}</>
            )}
          </Button>

          <p className="text-center text-xs leading-relaxed text-gray-600">
            Secured by Paystack. Your payment information is encrypted and secure.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function AmountButton({
  selected,
  onClick,
  children,
}: {
  selected: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        'h-12 cursor-pointer rounded-full text-sm font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]',
        selected
          ? 'bg-[#7B2D8E] text-white'
          : 'bg-derma-50 text-gray-900 hover:bg-derma-100',
      )}
    >
      {children}
    </button>
  )
}
