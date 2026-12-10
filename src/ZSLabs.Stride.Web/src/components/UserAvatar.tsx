interface UserAvatarProps {
  userId: number | null
  username: string | null
  size?: 'sm' | 'md'
}

// Cool/neutral tints only, so avatars are never mistaken for the warm priority colours.
const avatarTints = [
  'bg-[#dcefe7] text-[#13664e]',
  'bg-[#dfe8f5] text-[#2b528a]',
  'bg-[#ece3f6] text-[#62408c]',
  'bg-[#dcf0f2] text-[#1d6570]',
  'bg-[#ecefdc] text-[#4b561f]',
  'bg-[#e3e8ec] text-[#3c4c55]',
  'bg-[#e2e3f7] text-[#3b3f8f]',
]

function getInitials(username: string) {
  const parts = username.split(/[\s._-]+/).filter(Boolean)
  const initials = parts.length > 1 ? parts[0][0] + parts[1][0] : username.slice(0, 2)
  return initials.toUpperCase()
}

export function UserAvatar({ userId, username, size = 'md' }: UserAvatarProps) {
  const sizeClass = size === 'sm' ? 'size-5 text-[9px]' : 'size-[22px] text-[10px]'
  const baseClass = `${sizeClass} inline-grid flex-none place-items-center rounded-full font-bold`

  if (userId === null || !username) {
    return (
      <span aria-hidden="true" title="Unassigned" className={`${baseClass} border-[1.5px] border-dashed border-stride-subtle bg-white text-stride-subtle`}>
        ?
      </span>
    )
  }

  return (
    <span aria-hidden="true" title={username} className={`${baseClass} ${avatarTints[userId % avatarTints.length]}`}>
      {getInitials(username)}
    </span>
  )
}
