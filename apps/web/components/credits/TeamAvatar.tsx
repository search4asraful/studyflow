'use client';

import { useEffect, useRef, useState } from 'react';

interface TeamAvatarProps {
  username: string;
  name: string;
  initials: string;
}

export function TeamAvatar({ username, name, initials }: TeamAvatarProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    if (img.complete) {
      if (img.naturalWidth > 0) setLoaded(true);
      else setFailed(true);
    }
  }, []);

  return (
    <div
      className={`relative w-12 h-12 rounded-2xl overflow-hidden flex items-center justify-center shadow-md shrink-0 ${
        loaded && !failed
          ? 'bg-transparent'
          : 'bg-linear-to-tr from-accent to-sky-400 text-white font-mono font-bold text-base'
      }`}
    >
      {(!loaded || failed) && <span aria-hidden="true">{initials}</span>}
      {!failed && (
        <img
          ref={imgRef}
          src={`https://github.com/${username}.png?size=128`}
          alt={loaded ? `${name} GitHub avatar` : ''}
          width={48}
          height={48}
          loading="eager"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`absolute inset-0 block w-full h-full object-cover ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
