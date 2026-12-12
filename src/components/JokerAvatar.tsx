import { useEffect, useState } from 'react';

export type JokerMood = 'neutral' | 'happy' | 'sad';

interface JokerAvatarProps {
  lookX: number;
  lookY?: number;
  handsUp: boolean;
  mood: JokerMood;
  fxKey: number;
  height?: number;
}

const DARK = '#1C1C1E';
const CREAM = '#FFE9C2';
const RED = '#E31E24';
const LIME = '#95C11F';
const ORANGE = '#F39200';

export function JokerAvatar({
  lookX,
  lookY = 0.35,
  handsUp,
  mood,
  fxKey,
  height = 170,
}: JokerAvatarProps) {
  const [blinking, setBlinking] = useState(false);
  const [fxPhase, setFxPhase] = useState<'idle' | 'happy' | 'sad'>('idle');

  useEffect(() => {
    const interval = window.setInterval(() => {
      setBlinking(true);
      window.setTimeout(() => setBlinking(false), 140);
    }, 3400);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (fxKey === 0) return;
    if (mood === 'happy' || mood === 'sad') {
      setFxPhase(mood);
      const t = window.setTimeout(() => setFxPhase('idle'), 900);
      return () => window.clearTimeout(t);
    }
  }, [fxKey, mood]);

  const clampedX = Math.max(-1, Math.min(1, lookX));
  const clampedY = Math.max(-1, Math.min(1, lookY));
  const smile = mood === 'happy' ? 1.0 : mood === 'sad' ? -1.0 : 0.55;

  const pupilDx = clampedX * 6;
  const pupilDy = clampedY * 5;
  const eyeScaleY = blinking ? 0.08 : 1;

  const lift = smile < 0 ? -smile * 6 : 0;
  const raise = smile > 0.8 ? 3 : 0;

  const teethBottom = 116 + 12 * smile + 2;
  const mouthPath = `M 60 116 Q 100 ${116 + 14 * smile} 140 116 Q 100 ${
    116 + 62 * smile
  } 60 116 Z`;

  return (
    <div
      className="mx-auto select-none flex items-center justify-center overflow-hidden"
      style={{ height, width: (height * 200) / 190 }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 200 190"
        className={`w-full h-full overflow-visible transition-transform duration-300 ${
          fxPhase === 'happy'
            ? '-translate-y-3'
            : fxPhase === 'sad'
            ? 'animate-[jokerShake_0.45s_ease-in-out]'
            : ''
        }`}
      >
        <defs>
          <clipPath id="joker-left-eye-clip">
            <ellipse cx="78" cy="90" rx="13" ry={15 * eyeScaleY} />
          </clipPath>
          <clipPath id="joker-right-eye-clip">
            <ellipse cx="122" cy="90" rx="13" ry={15 * eyeScaleY} />
          </clipPath>
          <clipPath id="joker-mouth-clip">
            <path d={mouthPath} />
          </clipPath>
        </defs>

        {/* Body (Red Suit) */}
        <path
          d="M 46 212 L 46 188 Q 46 152 82 152 L 118 152 Q 154 152 154 188 L 154 212 Z"
          fill={RED}
          stroke={DARK}
          strokeWidth="4"
          strokeLinejoin="round"
        />

        {/* Green Bow Tie */}
        <path
          d="M 100 162 L 82 153 L 82 171 Z M 100 162 L 118 153 L 118 171 Z"
          fill={LIME}
          stroke={DARK}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <circle cx="100" cy="162" r="4.5" fill={DARK} />

        {/* Fries behind the head */}
        {[-0.38, 0, 0.38].map((rad, idx) => {
          const deg = (rad * 180) / Math.PI;
          const tx = 100 + (idx - 1) * 15;
          return (
            <g key={idx} transform={`translate(${tx}, 58) rotate(${deg})`}>
              <rect
                x="-6"
                y="-52"
                width="12"
                height="56"
                rx="6"
                fill={ORANGE}
                stroke={DARK}
                strokeWidth="2.5"
              />
            </g>
          );
        })}

        {/* Head */}
        <circle
          cx="100"
          cy="98"
          r="62"
          fill={CREAM}
          stroke={DARK}
          strokeWidth="4"
        />

        {/* Lettuce Crown (outline pass then fill pass) */}
        {[
          [64, 52, 17],
          [84, 40, 19],
          [110, 38, 19],
          [135, 52, 17],
        ].map(([cx, cy, r], i) => (
          <circle
            key={`outline-${i}`}
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={DARK}
            strokeWidth="6"
          />
        ))}
        {[
          [64, 52, 17],
          [84, 40, 19],
          [110, 38, 19],
          [135, 52, 17],
        ].map(([cx, cy, r], i) => (
          <circle key={`leaf-${i}`} cx={cx} cy={cy} r={r} fill={LIME} />
        ))}

        {/* Rosy Cheeks */}
        <circle cx="58" cy="112" r="9" fill={RED} fillOpacity="0.35" />
        <circle cx="142" cy="112" r="9" fill={RED} fillOpacity="0.35" />

        {/* Left Eye */}
        <ellipse cx="78" cy="90" rx="13" ry={15 * eyeScaleY} fill="#FFFFFF" />
        <g clipPath="url(#joker-left-eye-clip)">
          <g
            style={{
              transform: `translate(${pupilDx}px, ${pupilDy}px)`,
              transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <ellipse
              cx="78"
              cy="90"
              rx="6.5"
              ry={6.5 * (blinking ? 0.4 : 1)}
              fill={DARK}
            />
            <circle cx="80.2" cy="87.6" r="2.2" fill="#FFFFFF" />
          </g>
        </g>
        <ellipse
          cx="78"
          cy="90"
          rx="13"
          ry={15 * eyeScaleY}
          fill="none"
          stroke={DARK}
          strokeWidth="3"
        />

        {/* Right Eye */}
        <ellipse cx="122" cy="90" rx="13" ry={15 * eyeScaleY} fill="#FFFFFF" />
        <g clipPath="url(#joker-right-eye-clip)">
          <g
            style={{
              transform: `translate(${pupilDx}px, ${pupilDy}px)`,
              transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <ellipse
              cx="122"
              cy="90"
              rx="6.5"
              ry={6.5 * (blinking ? 0.4 : 1)}
              fill={DARK}
            />
            <circle cx="124.2" cy="87.6" r="2.2" fill="#FFFFFF" />
          </g>
        </g>
        <ellipse
          cx="122"
          cy="90"
          rx="13"
          ry={15 * eyeScaleY}
          fill="none"
          stroke={DARK}
          strokeWidth="3"
        />

        {/* Eyebrows */}
        <path
          d={`M 64 ${70 - raise} Q 78 ${Math.min(70 - raise, 68 - raise - lift) - 6} 92 ${
            68 - raise - lift
          }`}
          fill="none"
          stroke={DARK}
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d={`M 108 ${68 - raise - lift} Q 122 ${
            Math.min(68 - raise - lift, 70 - raise) - 6
          } 136 ${70 - raise}`}
          fill="none"
          stroke={DARK}
          strokeWidth="4"
          strokeLinecap="round"
        />

        {/* Mouth */}
        {smile > 0.05 ? (
          <g>
            <path d={mouthPath} fill={RED} />
            <g clipPath="url(#joker-mouth-clip)">
              <rect
                x="60"
                y="116"
                width="80"
                height={Math.max(0, teethBottom - 116)}
                fill="#FFFFFF"
              />
              {[80, 100, 120].map((tx) => (
                <line
                  key={tx}
                  x1={tx}
                  y1="116"
                  x2={tx}
                  y2={teethBottom}
                  stroke={DARK}
                  strokeWidth="1.6"
                />
              ))}
            </g>
            <path
              d={mouthPath}
              fill="none"
              stroke={DARK}
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
          </g>
        ) : (
          <g>
            <path
              d="M 72 128 Q 100 108 128 128"
              fill="none"
              stroke={DARK}
              strokeWidth="9"
              strokeLinecap="round"
            />
            <path
              d="M 72 128 Q 100 108 128 128"
              fill="none"
              stroke={RED}
              strokeWidth="5"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Hands covering eyes on password focus */}
        {[-1, 1].map((side) => {
          const x = handsUp ? 100 + side * 22 : 100 + side * 64;
          const y = handsUp ? 90 : 225;
          const rot = handsUp ? side * 10.3 : 0;
          return (
            <g
              key={side}
              style={{
                transform: `translate(${x}px, ${y}px) rotate(${rot}deg)`,
                transition: 'transform 360ms cubic-bezier(0.34, 1.45, 0.64, 1)',
              }}
            >
              <rect
                x="-19"
                y="17"
                width="38"
                height="12"
                rx="5"
                fill={ORANGE}
                stroke={DARK}
                strokeWidth="3"
              />
              <rect
                x="-21"
                y="-19"
                width="42"
                height="38"
                rx="16"
                fill={CREAM}
                stroke={DARK}
                strokeWidth="3.5"
              />
              <line
                x1="-7"
                y1="-19"
                x2="-7"
                y2="-4"
                stroke={DARK}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <line
                x1="7"
                y1="-19"
                x2="7"
                y2="-4"
                stroke={DARK}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
          );
        })}
      </svg>

      <style>{`
        @keyframes jokerShake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-7px); }
          40% { transform: translateX(6px); }
          60% { transform: translateX(-5px); }
          80% { transform: translateX(4px); }
        }
      `}</style>
    </div>
  );
}
