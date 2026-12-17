import React from 'react';
import type { PieceStyleId } from '../chess/types';

interface PieceProps {
  color: 'w' | 'b';
  role: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
  styleId: PieceStyleId;
  sizePercent?: number;
}

export const ChessPiece2D: React.FC<PieceProps> = ({ color, role, styleId, sizePercent = 84 }) => {
  const isWhite = color === 'w';

  // Palette calibration per piece style
  let fill = isWhite ? '#f8f5ec' : '#1f242c';
  let stroke = isWhite ? '#2c261f' : '#0b0d10';
  let detailStroke = isWhite ? '#524739' : '#cfd6e2';
  let accentFill = isWhite ? '#e4d8bd' : '#323946';
  let opacity = 1;

  if (styleId === 'glass') {
    fill = isWhite ? 'rgba(241, 247, 255, 0.88)' : 'rgba(26, 38, 56, 0.86)';
    stroke = isWhite ? '#7dd3fc' : '#38bdf8';
    detailStroke = isWhite ? '#0284c7' : '#bae6fd';
    accentFill = isWhite ? 'rgba(186, 230, 253, 0.6)' : 'rgba(56, 189, 248, 0.32)';
    opacity = 0.94;
  } else if (styleId === 'metallic') {
    fill = isWhite ? '#e5c158' : '#4a5568';
    stroke = isWhite ? '#78550b' : '#1a202c';
    detailStroke = isWhite ? '#fff4d2' : '#cbd5e0';
    accentFill = isWhite ? '#b88c1e' : '#2d3748';
  } else if (styleId === 'modern') {
    fill = isWhite ? '#ffffff' : '#17191e';
    stroke = isWhite ? '#1e293b' : '#090a0c';
    detailStroke = isWhite ? '#475569' : '#94a3b8';
    accentFill = isWhite ? '#e2e8f0' : '#2e3440';
  }

  const sw = styleId === 'modern' ? 1.8 : 1.5;

  const renderShape = () => {
    if (styleId === 'modern') {
      switch (role) {
        case 'p':
          return (
            <g>
              <circle cx="22.5" cy="14.5" r="5" fill={fill} stroke={stroke} strokeWidth={sw} />
              <path d="M16.5 34.5L19.5 20.5H25.5L28.5 34.5H16.5Z" fill={fill} stroke={stroke} strokeWidth={sw} />
              <rect x="13" y="34.5" width="19" height="4" rx="1.5" fill={accentFill} stroke={stroke} strokeWidth={sw} />
            </g>
          );
        case 'r':
          return (
            <g>
              <path d="M14 10H18V13H21V10H24V13H27V10H31V17H14V10Z" fill={fill} stroke={stroke} strokeWidth={sw} />
              <rect x="15.5" y="17" width="14" height="17" fill={fill} stroke={stroke} strokeWidth={sw} />
              <rect x="12" y="34" width="21" height="4.5" rx="1.5" fill={accentFill} stroke={stroke} strokeWidth={sw} />
            </g>
          );
        case 'n':
          return (
            <g>
              <path
                d="M15 34.5L17 22L13 20.5L17.5 11.5L24.5 9.5L30.5 14.5L28.5 34.5H15Z"
                fill={fill}
                stroke={stroke}
                strokeWidth={sw}
                strokeLinejoin="round"
              />
              <circle cx="19.5" cy="15" r="1.3" fill={detailStroke} />
              <rect x="12.5" y="34.5" width="20" height="4" rx="1.5" fill={accentFill} stroke={stroke} strokeWidth={sw} />
            </g>
          );
        case 'b':
          return (
            <g>
              <circle cx="22.5" cy="8.5" r="2.2" fill={fill} stroke={stroke} strokeWidth={sw} />
              <path d="M22.5 11C16.5 16 16 25 18 34H27C29 25 28.5 16 22.5 11Z" fill={fill} stroke={stroke} strokeWidth={sw} />
              <path d="M19.5 19.5L25.5 24" stroke={detailStroke} strokeWidth={1.6} strokeLinecap="round" />
              <rect x="12.5" y="34.5" width="20" height="4" rx="1.5" fill={accentFill} stroke={stroke} strokeWidth={sw} />
            </g>
          );
        case 'q':
          return (
            <g>
              <circle cx="11" cy="13" r="2" fill={fill} stroke={stroke} strokeWidth={1.4} />
              <circle cx="16.5" cy="10" r="2" fill={fill} stroke={stroke} strokeWidth={1.4} />
              <circle cx="22.5" cy="8.5" r="2.1" fill={fill} stroke={stroke} strokeWidth={1.4} />
              <circle cx="28.5" cy="10" r="2" fill={fill} stroke={stroke} strokeWidth={1.4} />
              <circle cx="34" cy="13" r="2" fill={fill} stroke={stroke} strokeWidth={1.4} />
              <path d="M12 15.5L15 34.5H30L33 15.5L27 22L22.5 13L18 22L12 15.5Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
              <rect x="12" y="34.5" width="21" height="4" rx="1.5" fill={accentFill} stroke={stroke} strokeWidth={sw} />
            </g>
          );
        case 'k':
          return (
            <g>
              <path d="M22.5 6V13M19 9.5H26" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
              <path d="M14 15H31L28.5 34.5H16.5L14 15Z" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
              <path d="M15.5 23H29.5" stroke={detailStroke} strokeWidth={1.6} />
              <rect x="12" y="34.5" width="21" height="4" rx="1.5" fill={accentFill} stroke={stroke} strokeWidth={sw} />
            </g>
          );
      }
    }

    // Classic Staunton / Glass / Metallic Tournament Silhouettes
    switch (role) {
      case 'p':
        return (
          <g>
            <path
              d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
              fill={fill}
              stroke={stroke}
              strokeWidth={sw}
              strokeLinecap="round"
            />
            <path d="M14.5 36.5h16" stroke={detailStroke} strokeWidth="1.2" strokeLinecap="round" />
          </g>
        );
      case 'r':
        return (
          <g strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" fill={fill} stroke={stroke} strokeWidth={sw} />
            <path d="M34 14l-3 3H14l-3-3" fill={accentFill} stroke={stroke} strokeWidth={sw} />
            <path d="M31 17v12.5H14V17" fill={fill} stroke={stroke} strokeWidth={sw} />
            <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" fill={accentFill} stroke={stroke} strokeWidth={sw} />
            <path d="M14 29.5h17" stroke={detailStroke} strokeWidth="1.2" />
          </g>
        );
      case 'n':
        return (
          <g strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"
              fill={fill}
              stroke={stroke}
              strokeWidth={sw}
            />
            <path
              d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"
              fill={fill}
              stroke={stroke}
              strokeWidth={sw}
            />
            <circle cx="15" cy="15.5" r="1.1" fill={detailStroke} />
            <path d="M12.5 37h23" stroke={detailStroke} strokeWidth="1.2" />
          </g>
        );
      case 'b':
        return (
          <g strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" fill={accentFill} stroke={stroke} strokeWidth={sw} />
            <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" fill={fill} stroke={stroke} strokeWidth={sw} />
            <circle cx="22.5" cy="8" r="2.5" fill={fill} stroke={stroke} strokeWidth={sw} />
            <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke={detailStroke} strokeWidth="1.4" />
          </g>
        );
      case 'q':
        return (
          <g strokeLinecap="round" strokeLinejoin="round">
            <circle cx="6" cy="12" r="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
            <circle cx="14" cy="9" r="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
            <circle cx="22.5" cy="8" r="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
            <circle cx="31" cy="9" r="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
            <circle cx="39" cy="12" r="2.3" fill={fill} stroke={stroke} strokeWidth={sw} />
            <path
              d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-13.5V25L7 14l2 12z"
              fill={fill}
              stroke={stroke}
              strokeWidth={sw}
            />
            <path
              d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"
              fill={accentFill}
              stroke={stroke}
              strokeWidth={sw}
            />
            <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" stroke={detailStroke} strokeWidth="1.2" />
          </g>
        );
      case 'k':
        return (
          <g strokeLinecap="round" strokeLinejoin="round">
            <path d="M22.5 11.63V6M20 8h5" stroke={stroke} strokeWidth="2.1" />
            <path
              d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"
              fill={fill}
              stroke={stroke}
              strokeWidth={sw}
            />
            <path
              d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"
              fill={fill}
              stroke={stroke}
              strokeWidth={sw}
            />
            <path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" stroke={detailStroke} strokeWidth="1.2" />
          </g>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 45 45"
      style={{ width: `${sizePercent}%`, height: `${sizePercent}%`, opacity }}
      className="select-none pointer-events-none drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]"
      aria-hidden="true"
    >
      {renderShape()}
    </svg>
  );
};
