import { useState, type ReactNode } from 'react';

type Props = {
  thumbnail: string | null;
  uid: string;
  className: string;
  fallback?: ReactNode;
};

export default function AnimalThumbnail({ thumbnail, uid, className, fallback = null }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!thumbnail || failed === thumbnail) return fallback;

  return (
    <img
      src={`data:image/jpeg;base64,${thumbnail}`}
      alt={`Photo of ${uid}`}
      className={`shrink-0 rounded-xl object-contain motion-safe:animate-[fadeIn_500ms_ease-out_80ms_both] ${className}`}
      onError={() => setFailed(thumbnail)}
    />
  );
}
