import { useId } from 'react';
import type {
  AvatarAccessory,
  AvatarAnimal,
  AvatarBackgroundId,
  AvatarConfig,
} from '../types/quizlab';

export interface AvatarAnimalOption {
  id: AvatarAnimal;
  label: string;
  accent: string;
}

export interface AvatarBackgroundOption {
  id: AvatarBackgroundId;
  label: string;
  from: string;
  to: string;
  ring: string;
}

export interface AvatarAccessoryOption {
  id: AvatarAccessory;
  label: string;
}

export const AVATAR_ANIMALS: AvatarAnimalOption[] = [
  { id: 'fox', label: 'Zorro', accent: '#F97316' },
  { id: 'cat', label: 'Gato', accent: '#8B5CF6' },
  { id: 'panda', label: 'Panda', accent: '#334155' },
  { id: 'frog', label: 'Rana', accent: '#10B981' },
  { id: 'duck', label: 'Pato', accent: '#F59E0B' },
  { id: 'axolotl', label: 'Ajolote', accent: '#EC4899' },
];

export const AVATAR_BACKGROUNDS: AvatarBackgroundOption[] = [
  { id: 'indigo', label: 'Índigo', from: '#6366F1', to: '#4338CA', ring: '#C7D2FE' },
  { id: 'violet', label: 'Violeta', from: '#A855F7', to: '#6D28D9', ring: '#DDD6FE' },
  { id: 'coral', label: 'Coral', from: '#FF6B8B', to: '#E11D48', ring: '#FECDD3' },
  { id: 'sky', label: 'Cielo', from: '#38BDF8', to: '#0284C7', ring: '#BAE6FD' },
  { id: 'amber', label: 'Sol', from: '#FCD34D', to: '#F59E0B', ring: '#FEF08A' },
  { id: 'mint', label: 'Menta', from: '#34D399', to: '#059669', ring: '#A7F3D0' },
  { id: 'lavender', label: 'Lavanda', from: '#EDE9FE', to: '#C4B5FD', ring: '#DDD6FE' },
  { id: 'peach', label: 'Durazno', from: '#FDBA74', to: '#FB7185', ring: '#FED7AA' },
];

export const AVATAR_ACCESSORIES: AvatarAccessoryOption[] = [
  { id: 'none', label: 'Sin accesorio' },
  { id: 'glasses', label: 'Lentes' },
  { id: 'beanie', label: 'Gorro' },
  { id: 'crown', label: 'Corona' },
  { id: 'mustache', label: 'Bigote' },
];

export const DEFAULT_AVATAR: AvatarConfig = {
  animal: 'axolotl',
  background: 'indigo',
  accessory: 'crown',
};

export function getRandomAvatar(): AvatarConfig {
  const animal =
    AVATAR_ANIMALS[Math.floor(Math.random() * AVATAR_ANIMALS.length)].id;
  const background =
    AVATAR_BACKGROUNDS[Math.floor(Math.random() * AVATAR_BACKGROUNDS.length)]
      .id;
  const accessory =
    AVATAR_ACCESSORIES[Math.floor(Math.random() * AVATAR_ACCESSORIES.length)]
      .id;
  return { animal, background, accessory };
}

interface AvatarSVGProps {
  config: AvatarConfig;
  size?: number;
  className?: string;
  title?: string;
}

function renderAnimal(animal: AvatarAnimal) {
  switch (animal) {
    case 'fox':
      return (
        <g>
          {/* Orejas puntiagudas */}
          <path d="M26 52 L24 22 L49 38 Z" fill="#EA580C" stroke="#9A3412" strokeWidth="2" strokeLinejoin="round" />
          <path d="M28 46 L27 27 L44 39 Z" fill="#FED7AA" />
          <path d="M24 22 L32 27 L25 32 Z" fill="#1E293B" />

          <path d="M94 52 L96 22 L71 38 Z" fill="#EA580C" stroke="#9A3412" strokeWidth="2" strokeLinejoin="round" />
          <path d="M92 46 L93 27 L76 39 Z" fill="#FED7AA" />
          <path d="M96 22 L88 27 L95 32 Z" fill="#1E293B" />

          {/* Cabeza */}
          <ellipse cx="60" cy="68" rx="34" ry="30" fill="#F97316" stroke="#9A3412" strokeWidth="2" />

          {/* Mejillas blancas en V */}
          <path
            d="M27 68 Q40 66 60 80 Q80 66 93 68 Q90 95 60 98 Q30 95 27 68 Z"
            fill="#FFF7ED"
          />

          {/* Ojos */}
          <circle cx="45" cy="64" r="5.2" fill="#0F172A" />
          <circle cx="75" cy="64" r="5.2" fill="#0F172A" />
          <circle cx="46.8" cy="62.2" r="1.9" fill="#FFFFFF" />
          <circle cx="76.8" cy="62.2" r="1.9" fill="#FFFFFF" />

          {/* Rubor */}
          <ellipse cx="36" cy="73" rx="4.5" ry="2.6" fill="#FB7185" opacity="0.55" />
          <ellipse cx="84" cy="73" rx="4.5" ry="2.6" fill="#FB7185" opacity="0.55" />

          {/* Nariz y sonrisa */}
          <ellipse cx="60" cy="74.5" rx="4.2" ry="3" fill="#0F172A" />
          <path d="M55 80 Q60 84 65 80" fill="none" stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );

    case 'cat':
      return (
        <g>
          {/* Orejas triangulares */}
          <path d="M27 54 L26 24 L50 38 Z" fill="#A78BFA" stroke="#5B21B6" strokeWidth="2" strokeLinejoin="round" />
          <path d="M31 48 L30 30 L45 39 Z" fill="#F9A8D4" />
          <path d="M93 54 L94 24 L70 38 Z" fill="#A78BFA" stroke="#5B21B6" strokeWidth="2" strokeLinejoin="round" />
          <path d="M89 48 L90 30 L75 39 Z" fill="#F9A8D4" />

          {/* Cabeza */}
          <ellipse cx="60" cy="68" rx="33" ry="29" fill="#C4B5FD" stroke="#5B21B6" strokeWidth="2" />

          {/* Marquitas en la frente */}
          <path d="M55 41 L55 48 M60 39 L60 49 M65 41 L65 48" stroke="#7C3AED" strokeWidth="2.4" strokeLinecap="round" />

          {/* Ojos */}
          <circle cx="45" cy="64" r="5.4" fill="#0F172A" />
          <circle cx="75" cy="64" r="5.4" fill="#0F172A" />
          <circle cx="47" cy="62" r="2" fill="#FFFFFF" />
          <circle cx="77" cy="62" r="2" fill="#FFFFFF" />

          {/* Bigotes */}
          <path d="M22 69 L34 71 M21 75 L34 75" stroke="#5B21B6" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
          <path d="M98 69 L86 71 M99 75 L86 75" stroke="#5B21B6" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />

          {/* Rubor */}
          <ellipse cx="36" cy="73" rx="4.5" ry="2.6" fill="#F472B6" opacity="0.5" />
          <ellipse cx="84" cy="73" rx="4.5" ry="2.6" fill="#F472B6" opacity="0.5" />

          {/* Nariz y boca :3 */}
          <polygon points="60,73 56.5,69.5 63.5,69.5" fill="#F43F5E" />
          <path d="M52 77 Q56 81 60 76 Q64 81 68 77" fill="none" stroke="#1E1B4B" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );

    case 'panda':
      return (
        <g>
          {/* Orejas redondas */}
          <circle cx="32" cy="40" r="11" fill="#1E293B" />
          <circle cx="88" cy="40" r="11" fill="#1E293B" />
          <circle cx="32" cy="40" r="5" fill="#334155" />
          <circle cx="88" cy="40" r="5" fill="#334155" />

          {/* Cabeza */}
          <ellipse cx="60" cy="68" rx="34" ry="30" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2.2" />

          {/* Parches oculares */}
          <ellipse cx="44.5" cy="64" rx="9.5" ry="11" transform="rotate(-14 44.5 64)" fill="#1E293B" />
          <ellipse cx="75.5" cy="64" rx="9.5" ry="11" transform="rotate(14 75.5 64)" fill="#1E293B" />

          {/* Ojos brillantes */}
          <circle cx="45" cy="64" r="3.6" fill="#FFFFFF" />
          <circle cx="75" cy="64" r="3.6" fill="#FFFFFF" />
          <circle cx="45.8" cy="64" r="1.8" fill="#0F172A" />
          <circle cx="75.8" cy="64" r="1.8" fill="#0F172A" />

          {/* Rubor */}
          <ellipse cx="35" cy="76" rx="4.8" ry="2.6" fill="#FB7185" opacity="0.55" />
          <ellipse cx="85" cy="76" rx="4.8" ry="2.6" fill="#FB7185" opacity="0.55" />

          {/* Nariz y sonrisa */}
          <ellipse cx="60" cy="73.5" rx="4.5" ry="3" fill="#1E293B" />
          <path d="M54 79 Q60 84 66 79" fill="none" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );

    case 'frog':
      return (
        <g>
          {/* Ojos saltones superiores */}
          <circle cx="42" cy="43" r="11" fill="#34D399" stroke="#065F46" strokeWidth="2" />
          <circle cx="78" cy="43" r="11" fill="#34D399" stroke="#065F46" strokeWidth="2" />

          {/* Cabeza */}
          <ellipse cx="60" cy="68" rx="35" ry="28" fill="#34D399" stroke="#065F46" strokeWidth="2" />

          {/* Panza/barbilla clara */}
          <ellipse cx="60" cy="80" rx="24" ry="13" fill="#A7F3D0" opacity="0.85" />

          {/* Pupilas en línea con ojos unificados y en las cuencas */}
          <circle cx="42" cy="44" r="6.8" fill="#FFFFFF" />
          <circle cx="78" cy="44" r="6.8" fill="#FFFFFF" />
          <circle cx="43" cy="44" r="3.6" fill="#0F172A" />
          <circle cx="79" cy="44" r="3.6" fill="#0F172A" />
          <circle cx="44.5" cy="42.5" r="1.4" fill="#FFFFFF" />
          <circle cx="80.5" cy="42.5" r="1.4" fill="#FFFFFF" />

          {/* Rubor */}
          <ellipse cx="35" cy="69" rx="5" ry="2.8" fill="#FB7185" opacity="0.6" />
          <ellipse cx="85" cy="69" rx="5" ry="2.8" fill="#FB7185" opacity="0.6" />

          {/* Fosas nasales */}
          <circle cx="55" cy="64" r="1.4" fill="#065F46" />
          <circle cx="65" cy="64" r="1.4" fill="#065F46" />

          {/* Gran sonrisa */}
          <path d="M44 74 Q60 86 76 74" fill="none" stroke="#065F46" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      );

    case 'duck':
      return (
        <g>
          {/* Copetito */}
          <path
            d="M55 39 Q52 28 60 32 Q64 25 67 34 Q72 30 67 40 Z"
            fill="#FBBF24"
            stroke="#B45309"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />

          {/* Cabeza */}
          <ellipse cx="60" cy="68" rx="33" ry="29" fill="#FDE047" stroke="#B45309" strokeWidth="2" />

          {/* Ojos */}
          <circle cx="45" cy="62" r="5" fill="#0F172A" />
          <circle cx="75" cy="62" r="5" fill="#0F172A" />
          <circle cx="46.8" cy="60.2" r="1.9" fill="#FFFFFF" />
          <circle cx="76.8" cy="60.2" r="1.9" fill="#FFFFFF" />

          {/* Rubor */}
          <ellipse cx="35" cy="71" rx="4.6" ry="2.6" fill="#FB7185" opacity="0.55" />
          <ellipse cx="85" cy="71" rx="4.6" ry="2.6" fill="#FB7185" opacity="0.55" />

          {/* Pico naranja */}
          <ellipse cx="60" cy="75" rx="13" ry="7.5" fill="#FB923C" stroke="#C2410C" strokeWidth="1.8" />
          <path d="M49 75 Q60 80 71 75" fill="none" stroke="#9A3412" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="56" cy="72" r="1.1" fill="#9A3412" />
          <circle cx="64" cy="72" r="1.1" fill="#9A3412" />
        </g>
      );

    case 'axolotl':
      return (
        <g>
          {/* Branquias plumosas izquierda */}
          <g fill="#F43F5E" stroke="#9F1239" strokeWidth="1.6">
            <ellipse cx="22" cy="54" rx="10" ry="4.5" transform="rotate(-24 22 54)" />
            <ellipse cx="19" cy="66" rx="10.5" ry="4.5" transform="rotate(-4 19 66)" />
            <ellipse cx="23" cy="78" rx="9.5" ry="4.3" transform="rotate(20 23 78)" />
          </g>
          {/* Branquias plumosas derecha */}
          <g fill="#F43F5E" stroke="#9F1239" strokeWidth="1.6">
            <ellipse cx="98" cy="54" rx="10" ry="4.5" transform="rotate(24 98 54)" />
            <ellipse cx="101" cy="66" rx="10.5" ry="4.5" transform="rotate(4 101 66)" />
            <ellipse cx="97" cy="78" rx="9.5" ry="4.3" transform="rotate(-20 97 78)" />
          </g>

          {/* Cabeza */}
          <ellipse cx="60" cy="68" rx="33" ry="28" fill="#FBCFE8" stroke="#BE185D" strokeWidth="2" />

          {/* Ojos */}
          <circle cx="45" cy="64" r="5" fill="#0F172A" />
          <circle cx="75" cy="64" r="5" fill="#0F172A" />
          <circle cx="46.8" cy="62.2" r="1.9" fill="#FFFFFF" />
          <circle cx="76.8" cy="62.2" r="1.9" fill="#FFFFFF" />

          {/* Rubor */}
          <ellipse cx="36" cy="73" rx="4.6" ry="2.6" fill="#F43F5E" opacity="0.45" />
          <ellipse cx="84" cy="73" rx="4.6" ry="2.6" fill="#F43F5E" opacity="0.45" />

          {/* Sonrisa amplia */}
          <path d="M47 75 Q60 84 73 75" fill="none" stroke="#9F1239" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
  }
}

function renderAccessory(accessory: AvatarAccessory, animal: AvatarAnimal) {
  const eyeY = animal === 'frog' ? 44 : 64;

  switch (accessory) {
    case 'none':
      return null;

    case 'glasses':
      return (
        <g>
          <rect
            x="33"
            y={eyeY - 9}
            width="23"
            height="17"
            rx="5"
            fill="rgba(255,255,255,0.22)"
            stroke="#0F172A"
            strokeWidth="2.6"
          />
          <rect
            x="64"
            y={eyeY - 9}
            width="23"
            height="17"
            rx="5"
            fill="rgba(255,255,255,0.22)"
            stroke="#0F172A"
            strokeWidth="2.6"
          />
          <path d="M56 64 H64" transform={`translate(0, ${eyeY - 64})`} stroke="#0F172A" strokeWidth="2.6" />
          <path d="M27 62 L33 62 M87 62 L93 62" transform={`translate(0, ${eyeY - 64})`} stroke="#0F172A" strokeWidth="2.2" strokeLinecap="round" />
          <path d={`M37 ${eyeY - 5} L43 ${eyeY - 5}`} stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
          <path d={`M68 ${eyeY - 5} L74 ${eyeY - 5}`} stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
        </g>
      );

    case 'beanie':
      return (
        <g>
          {/* Pompón */}
          <circle cx="60" cy="14" r="6.5" fill="#FBBF24" stroke="#92400E" strokeWidth="1.8" />
          {/* Cúpula del gorro */}
          <path
            d="M32 42 C34 21 86 21 88 42 Z"
            fill="#4F46E5"
            stroke="#312E81"
            strokeWidth="2"
          />
          {/* Franja decorativa */}
          <path d="M36 35 Q60 31 84 35" fill="none" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" />
          {/* Borde tejido */}
          <rect
            x="29"
            y="38"
            width="62"
            height="10"
            rx="5"
            fill="#6366F1"
            stroke="#312E81"
            strokeWidth="2"
          />
          <path d="M40 39 V47 M50 39 V47 M60 39 V47 M70 39 V47 M80 39 V47" stroke="#312E81" strokeWidth="1.4" opacity="0.5" />
        </g>
      );

    case 'crown':
      return (
        <g>
          <path
            d="M37 40 L40 21 L51 30 L60 17 L69 30 L80 21 L83 40 Z"
            fill="#FBBF24"
            stroke="#B45309"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="37" y="36" width="46" height="6" rx="2.5" fill="#F59E0B" stroke="#B45309" strokeWidth="1.6" />
          {/* Gemas */}
          <circle cx="60" cy="29" r="2.6" fill="#FF4D6D" />
          <circle cx="48" cy="33" r="2" fill="#0EA5E9" />
          <circle cx="72" cy="33" r="2" fill="#10B981" />
        </g>
      );

    case 'mustache':
      return (
        <g>
          <path
            d="M60 75 C55 70 46 70 41 76 C45 81 55 81 60 77 C65 81 75 81 79 76 C74 70 65 70 60 75 Z"
            fill="#334155"
            stroke="#0F172A"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </g>
      );
  }
}

export function AvatarSVG({
  config,
  size = 96,
  className = '',
  title,
}: AvatarSVGProps) {
  const rawId = useId();
  const safeId = rawId.replace(/:/g, '');
  const gradId = `ql-bg-${safeId}`;
  const clipId = `ql-clip-${safeId}`;

  const bg =
    AVATAR_BACKGROUNDS.find((item) => item.id === config.background) ??
    AVATAR_BACKGROUNDS[0];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className={className}
      role="img"
      aria-label={title ?? `Avatar ${config.animal}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={bg.from} />
          <stop offset="100%" stopColor={bg.to} />
        </linearGradient>
        <clipPath id={clipId}>
          <circle cx="60" cy="60" r="54" />
        </clipPath>
      </defs>

      {/* Fondo circular y aro exterior */}
      <circle cx="60" cy="60" r="56" fill={bg.ring} />
      <circle cx="60" cy="60" r="54" fill={`url(#${gradId})`} />

      {/* Brillo sutil superior */}
      <g clipPath={`url(#${clipId})`}>
        <ellipse cx="46" cy="24" rx="34" ry="16" fill="#FFFFFF" opacity="0.18" />
        {renderAnimal(config.animal)}
        {renderAccessory(config.accessory, config.animal)}
      </g>

      <circle
        cx="60"
        cy="60"
        r="54"
        fill="none"
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="2.5"
      />
    </svg>
  );
}
