import { useState } from 'react';
import { Teacher } from '../types';

interface TeacherAvatarProps {
  teacher: Pick<Teacher, 'name' | 'avatarPath' | 'elo'> | null | undefined;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showEloBadge?: boolean;
  highlight?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<TeacherAvatarProps['size']>, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-24 h-24 text-2xl',
};

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function TeacherAvatar({
  teacher,
  size = 'md',
  showEloBadge = false,
  highlight = false,
  className = '',
}: TeacherAvatarProps) {
  const [imgError, setImgError] = useState(false);

  if (!teacher) {
    return (
      <div
        className={`rounded-full bg-[#21201D] border border-[#3E3B37] flex items-center justify-center text-[#8B8987] font-display font-bold shrink-0 ${SIZE_CLASSES[size]} ${className}`}
      >
        ?
      </div>
    );
  }

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      <div
        className={`rounded-full overflow-hidden bg-[#2E2C29] flex items-center justify-center font-display font-bold text-white border-2 ${
          highlight ? 'border-[#81B64C] ring-2 ring-[#81B64C]/35' : 'border-[#46433E]'
        } ${SIZE_CLASSES[size]}`}
      >
        {!imgError && teacher.avatarPath ? (
          <img
            src={teacher.avatarPath}
            alt={teacher.name}
            className="w-full h-full object-cover object-top"
            onError={() => setImgError(true)}
          />
        ) : (
          <span>{getInitials(teacher.name)}</span>
        )}
      </div>
      {showEloBadge && (
        <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 bg-[#21201D] border border-[#46433E] text-[#BABABA] text-[10px] font-display font-bold px-1.5 py-0.5 rounded-full leading-none whitespace-nowrap shadow">
          {teacher.elo}
        </span>
      )}
    </div>
  );
}
