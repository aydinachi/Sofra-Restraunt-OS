import React, { useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { MenuItem } from '../types/models';

interface DishMediaProps {
  item: MenuItem;
  title: string;
  className?: string;
}

export const DishMedia: React.FC<DishMediaProps> = ({ item, title, className = 'h-44 w-full' }) => {
  const [failed, setFailed] = useState(false);

  if (item.imageUrl && !failed) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={item.imageUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>
    );
  }

  // Intentional typographic/culinary visual card for dishes without photo asset
  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 p-4 text-white ${className}`}
    >
      <div className="flex items-center justify-between text-emerald-200/80">
        <UtensilsCrossed className="h-5 w-5" />
        <span className="font-mono text-xs tabular-nums">
          ~{item.prepMinutesEstimate} min
        </span>
      </div>
      <div>
        <p className="font-display text-base font-semibold leading-snug line-clamp-2 text-white">
          {title}
        </p>
      </div>
    </div>
  );
};
