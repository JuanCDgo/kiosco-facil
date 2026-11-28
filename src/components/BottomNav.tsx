import React from 'react';
import { Package, ShoppingBag, Store, Wallet } from 'lucide-react';

export type TabActiva = 'cobrar' | 'productos' | 'caja' | 'negocio';

interface BottomNavProps {
  tabActiva: TabActiva;
  onChange: (tab: TabActiva) => void;
  unidadesCarrito: number;
}

const TABS: Array<{ id: TabActiva; label: string; Icon: typeof ShoppingBag }> = [
  { id: 'cobrar', label: 'Cobrar', Icon: ShoppingBag },
  { id: 'productos', label: 'Productos', Icon: Package },
  { id: 'caja', label: 'Caja', Icon: Wallet },
  { id: 'negocio', label: 'Negocio', Icon: Store },
];

export function BottomNav({
  tabActiva,
  onChange,
  unidadesCarrito,
}: BottomNavProps): React.JSX.Element {
  return (
    <nav className="kf-bottom-nav" aria-label="Navegación principal">
      {TABS.map(({ id, label, Icon }) => {
        const activa = tabActiva === id;
        return (
          <button
            key={id}
            type="button"
            className={`kf-nav-btn ${activa ? 'active' : ''}`}
            onClick={() => onChange(id)}
            aria-current={activa ? 'page' : undefined}
          >
            <span className="kf-nav-icon-wrap">
              <Icon size={21} strokeWidth={activa ? 2.2 : 1.8} />
              {id === 'cobrar' && unidadesCarrito > 0 ? (
                <span className="kf-nav-badge tabular">{unidadesCarrito}</span>
              ) : null}
            </span>
            <span className="kf-nav-label">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
