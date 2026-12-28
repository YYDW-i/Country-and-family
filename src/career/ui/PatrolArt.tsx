import type { Point } from "../frontier";
import { portraits } from "./assets";

// Keep each image clipped to its cell. The baseline follows the collision footprint.
export function Building({
  type,
  x,
  y,
  size,
}: {
  type: number;
  x: number;
  y: number;
  size: number;
}) {
  const cell = [
    "0 0 668 616",
    "770 0 484 612",
    "0 623 627 610",
    "627 622 627 611",
  ][type];
  return (
    <g pointerEvents="none">
      <ellipse
        cx={x}
        cy={y - 6}
        rx={size * 0.47}
        ry={size * 0.12}
        fill="#1c18175e"
      />
      <svg
        x={x - size / 2}
        y={y - size}
        width={size}
        height={size}
        viewBox={cell}
        preserveAspectRatio="xMidYMax meet"
        overflow="hidden"
      >
        <image href={portraits.bastions} width="1254" height="1254" />
      </svg>
    </g>
  );
}
type Props = {
  p: Point & { walk?: number; facing?: number };
  kind: string;
  hp: number;
  max: number;
  face: number;
  hurt: boolean;
  clock: number;
  strike: number;
  wind?: number;
  friend?: boolean;
  guard?: boolean;
  bow?: boolean;
  dash?: boolean;
};
export function Soldier({
  p,
  kind,
  hp,
  max,
  face,
  hurt,
  clock,
  strike,
  wind = 0,
  friend,
  guard,
  bow,
  dash,
}: Props) {
  const own = kind === "我",
    boss = kind === "将",
    archer = kind === "弓" || bow,
    spear = kind === "枪" || boss,
    shield = kind === "卫" || guard;
  const coat = hurt
    ? "#fff1c9"
    : own
      ? "#15616b"
      : friend
        ? "#326587"
        : boss
          ? "#5a1427"
          : "#982817";
  const edge = own ? "#ffe290" : friend ? "#aceaf8" : "#f6bd75";
  const metal = hurt
    ? "#fff"
    : own
      ? "#527985"
      : friend
        ? "#50748a"
        : boss
          ? "#5b4e49"
          : "#6c4842";
  const scale = boss ? 1.38 : own ? 1.16 : 1;
  const moving = p.walk === clock && clock > 0;
  const phase = moving ? Math.sin(clock * 0.45) : 0,
    stride = phase * 8;
  const attack = strike > 0 ? Math.sin(Math.min(1, strike / 12) * Math.PI) : 0;
  const lean = dash
    ? 38
    : hurt
      ? -12
      : wind
        ? -8
        : attack * 14 + (moving ? 6 : 0);
  const swing = wind
    ? -84 + wind * 2
    : attack * (spear ? 43 : 105) - 15 + stride;
  const dir =
    (moving && !strike && !wind ? p.facing || face : face) < 0 ? -1 : 1;
  return (
    <g
      className="patrol-figure"
      data-actor={kind}
      data-action={
        strike ? "attack" : wind ? "ready" : moving ? "walk" : "idle"
      }
      transform={"translate(" + p.x + " " + p.y + ") scale(" + scale + ")"}
    >
      <ellipse
        rx="21"
        ry="8"
        fill="#150e1460"
        stroke={own ? edge : friend ? "#80d9ed" : "#50181180"}
        strokeWidth={own ? 2.8 : 1.5}
      />
      <g
        transform={"scale(" + dir + " 1)"}
        stroke="#22181b"
        strokeWidth="1.45"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {[-1, 1].map((side) => {
          const x = side * (5 + stride),
            y = -1 - Math.max(0, side * Math.cos(clock * 0.45) * +moving * 6);
          return (
            <g key={side}>
              <path
                d={
                  "M" +
                  side * 4 +
                  " -23 L" +
                  (x / 2 + 4) +
                  " -13 L" +
                  x +
                  " " +
                  (y - 3)
                }
                fill="none"
                stroke="#2a2325"
                strokeWidth="9"
              />
              <path
                d={
                  "M" +
                  side * 4 +
                  " -22 L" +
                  (x / 2 + 4) +
                  " -13 L" +
                  x +
                  " " +
                  (y - 3)
                }
                fill="none"
                stroke={metal}
                strokeWidth="5"
              />
              <path
                transform={"translate(" + x + " " + y + ")"}
                d="M-4 -7H3L4 -4L9 -2V0H-4Z"
                fill="#342625"
              />
            </g>
          );
        })}
        <g
          transform={
            "translate(0 " +
            Math.abs(phase) * -2 +
            ") rotate(" +
            lean +
            " 0 -20)"
          }
        >
          <path
            d={
              "M-5 -46Q-22 -41 " +
              (-17 - Math.abs(stride)) +
              " -32L" +
              (-21 - Math.abs(stride)) +
              " -13L-9 -18L1 -15L7 -39Z"
            }
            fill={coat}
          />
          <path
            d="M-10 -30L-15 -15L-4 -13L1 -19L4 -13L14 -16L10 -30"
            fill={metal}
          />
          <path
            d="M-10 -24L-12 -17L-6 -16M11 -25L13 -18L7 -16"
            stroke={edge}
            fill="none"
            strokeWidth="1"
          />
          <path d="M-10 -44Q0 -51 12 -43L9 -25H-9Z" fill={metal} />
          <path
            d="M-8 -39L2 -33L11 -38M-9 -35L2 -30L10 -33"
            fill="none"
            stroke={edge}
            strokeWidth="1"
          />
          <path d="M-11 -30H11V-25H-11Z" fill="#352125" />
          <path d="M2 -31H8V-25H2Z" fill={edge} />
          <path d="M-13 -44Q-7 -51 12 -45L8 -40L-1 -42Z" fill={coat} />
          <g transform={"rotate(" + (wind ? -9 : attack * 10) + " 0 -47)"}>
            <path
              d="M-7 -60H10L11 -53L13 -51L10 -50L8 -45H-4L-8 -50Z"
              fill="#efba85"
            />
            <path d="M5 -54L10 -55M8 -49L10 -49" fill="none" />
            <path
              d="M-11 -53Q-12 -67 1 -68Q11 -68 12 -58L16 -56L1 -55L-1 -45L-12 -44Z"
              fill={metal}
            />
            <path
              d="M-11 -54L15 -57M-8 -50L-3 -50M-7 -47L-3 -47M1 -66L4 -56"
              fill="none"
              stroke={edge}
              strokeWidth="1.6"
            />
            <path
              d={
                "M2 -66Q-3 -79 -16 -69L-24 " +
                (-62 + phase * 3) +
                "Q-9 -71 -4 -65Z"
              }
              fill={own ? "#f1b548" : friend ? "#95e5ef" : "#f14b29"}
            />
            <circle cy="-67" r="2.5" fill={edge} />
            {boss && <path d="M4 -46L12 -49L10 -34L5 -39Z" fill="#211920" />}
          </g>
          <g transform={"rotate(" + (archer ? 0 : stride) + " -6 -40)"}>
            <path
              d="M-7 -40L-5 -32L14 -35"
              stroke="#291d1e"
              fill="none"
              strokeWidth="9"
            />
            <path
              d="M-7 -40L-5 -32L14 -35"
              stroke={coat}
              fill="none"
              strokeWidth="6"
            />
            <path d="M-15 -37L-12 -44L-5 -45L0 -39L-4 -35Z" fill={metal} />
            <path d="M-14 -39L-5 -38" stroke={edge} />
            <g
              transform={
                "translate(" + (archer ? 22 : 13 + attack * 13) + " -34)"
              }
            >
              {archer ? (
                <>
                  <path
                    d="M-4 -24Q15 -4 -3 22"
                    stroke="#fec66f"
                    strokeWidth="3"
                    fill="none"
                  />
                  <path
                    d={
                      "M-4 -24L" + (-12 - (wind ? 10 : 0)) + " 0L-3 22M-18 0H18"
                    }
                    stroke="#ffefc3"
                    fill="none"
                  />
                </>
              ) : shield ? (
                <>
                  <path
                    d="M-8 -9L9 -14L18 -9L14 10L4 19L-7 10Z"
                    fill="#853823"
                    stroke="#e7bb6d"
                    strokeWidth="2"
                  />
                  <circle cx="5" cy="1" r="6" fill="#e4b769" />
                </>
              ) : (
                <g transform={"rotate(" + swing + ")"}>
                  {spear ? (
                    <>
                      <path
                        d="M-18 24L33 -41"
                        stroke="#552e18"
                        strokeWidth="4"
                      />
                      <path d="M24 -34L26 -39L42 -51L32 -33Z" fill="#eaf3f2" />
                      <path d="M24 -32L14 -29L19 -19Z" fill="#d6321d" />
                    </>
                  ) : (
                    <>
                      <path d="M-6 8L11 -13" stroke="#642714" strokeWidth="4" />
                      <path
                        d="M2 -11L9 -5Q34 -26 33 -41L26 -32Z"
                        fill="#e0edf2"
                      />
                      <path d="M1 -12L11 -4" stroke="#ffd778" strokeWidth="3" />
                    </>
                  )}
                </g>
              )}
              <circle r="4" fill="#ae6d3c" />
            </g>
          </g>
        </g>
      </g>
      {!own && (
        <g>
          <rect x="-20" width="40" y="-83" height="5" fill="#2d1919" />
          <rect
            x="-19"
            width={(38 * hp) / max}
            y="-82"
            height="3"
            fill={friend ? "#80e9fa" : "#ff9273"}
          />
          <text
            y="-88"
            fontSize="14"
            fill={friend ? "#b9f7ff" : "#fff3cf"}
            stroke="#291e19"
            strokeWidth="4"
            paintOrder="stroke"
            textAnchor="middle"
          >
            {kind}
          </text>
        </g>
      )}
    </g>
  );
}
