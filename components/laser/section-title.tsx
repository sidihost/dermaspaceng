/** Section titles on the laser page: plain words, then one line of large italic. */
export function SectionTitle({ lead, accent, dark = false }: { lead: string; accent: string; dark?: boolean }) {
  return (
    <h2 className={`text-[34px] font-bold leading-[1.05] tracking-tight lg:text-5xl ${dark ? 'text-white' : 'text-gray-900'}`}>
      <span className="block text-balance">{lead}</span>{' '}
      <span className={`block break-words font-serif text-[54px] pb-2 italic leading-[1.02] lg:text-[84px] ${dark ? 'text-[#EBDCF2]' : 'text-[#7B2D8E]'}`}>
        {accent}
      </span>
    </h2>
  )
}
