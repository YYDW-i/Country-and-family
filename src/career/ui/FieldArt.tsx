import { memo } from "react";
import {
  WIDTH,
  HEIGHT,
  missions,
  traceAt,
  terrain,
  type Point,
  type Block,
} from "../frontier";
import {
  waypoint,
  dist,
  objective,
  wardActive,
  reach,
  type Skirmish,
} from "../skirmish";

function Cover({ block: a, snow }: { block: Block; snow: boolean }) {
  const { w, h } = a;
  return (
    <g transform={"translate(" + a.x + " " + a.y + ")"}>
      {a.kind === "water" ? (
        <>
          <rect width={w} height={h} fill="url(#current)" />
          <path
            d={"M0 0v" + h + "M" + w + " 0v" + h}
            stroke="#d0dfc3"
            strokeWidth="5"
            opacity=".5"
          />
        </>
      ) : a.kind === "wall" ? (
        <>
          <rect width={w} height={h} fill="url(#stockade)" />
          <path
            d={"M10 0v" + h + "M58 0v" + h}
            stroke="#432d23"
            strokeWidth="7"
          />
        </>
      ) : a.kind === "tent" ? (
        <g transform={"scale(" + w / 140 + " " + h / 110 + ")"}>
          <path d="M-5 98V45L69 -24L143 45V96L70 121Z" fill="#473928" />
          <path d="M0 38L69 -28L142 38V90L69 103L0 87Z" fill="#bc9661" />
          <path d="M0 38L69 -28L142 38L70 56Z" fill="#e0c893" />
          <path d="M0 38L70 56V103L0 87Z" fill="#96714b" />
          <path d="M49 98L69 54L88 100L69 106Z" fill="#282324" />
          <path
            d="M69 -28V-62l35 8-35 9"
            fill="#ad3221"
            stroke="#4c3326"
            strokeWidth="3"
          />
        </g>
      ) : (
        <g transform={"scale(" + w / 146 + " " + h / 102 + ")"}>
          <path
            d="M-8 88L-3 18L52 0L108 4L141 25L156 90L124 111L20 104Z"
            fill="#27292066"
          />
          <path
            d="M0 68L5 19L63 -10L127 4L145 77L108 101L49 94Z"
            fill="#484b3e"
          />
          <path
            d="M4 57L29 27L56 44L47 93L17 77ZM61 88L77 41L132 24L140 67L107 91Z"
            fill="#686a58"
          />
          <path
            d="M4 45L8 9L62 -14L125 -4L138 29L99 55L56 38L20 52Z"
            fill={snow ? "#dae2de" : "#a39d7a"}
          />
          <path
            d="M12 14L64 -10L118 1L61 4ZM41 32L71 24L103 36L72 32Z"
            fill="#e4dfbb"
            opacity=".65"
          />
        </g>
      )}
    </g>
  );
}

export const FieldArt = memo(function FieldArt({ stage }: { stage: number }) {
  const { ground, points } = missions[stage],
    snow = ground === "snow",
    fort = ground === "camp";
  const tones = {
    steppe: ["#b8b173", "#777743", "#d4b57a"],
    ford: ["#98a775", "#45624c", "#c1ac7e"],
    camp: ["#958066", "#594e46", "#bb9566"],
    snow: ["#c1d3d0", "#7d949b", "#d7d8c6"],
  }[ground];
  // The trail follows the same passes and bridges as click-to-move.
  let trail = { x: 150, y: 575 },
    road = "M150 575";
  for (const [x, y] of points) {
    for (let j = 0; j < 24 && (trail.x !== x || trail.y !== y); j++) {
      trail = waypoint(stage, trail, { x, y });
      road += " L" + trail.x + " " + trail.y;
    }
  }
  return (
    <g>
      <defs>
        <radialGradient id="hill">
          <stop stopColor={tones[0]} />
          <stop offset="1" stopColor={tones[1]} />
        </radialGradient>
        <pattern
          id="stockade"
          width="69"
          height="17"
          patternUnits="userSpaceOnUse"
        >
          <rect width="69" height="17" fill="#503a2c" />
          <path d="M2 9H66" stroke="#976c43" strokeWidth="11" />
          <path d="M2 5H66" stroke="#bd9964" strokeWidth="3" />
        </pattern>
        <pattern
          id="current"
          width="75"
          height="86"
          patternUnits="userSpaceOnUse"
        >
          <rect width="75" height="86" fill="#3c7573" />
          <path
            d="M11 8q14 18 2 49m26-23q-11 18 3 42m23-85q-8 19 4 43"
            fill="none"
            stroke="#a9dfd2"
            strokeWidth="3"
            opacity=".44"
          />
        </pattern>
        <pattern
          id="scree"
          width="237"
          height="189"
          patternUnits="userSpaceOnUse"
        >
          {Array.from({ length: 42 }, (_, i) => (
            <g
              key={i}
              transform={
                "translate(" +
                ((i * 73) % 237) +
                " " +
                ((i * i * 17) % 189) +
                ")"
              }
            >
              <ellipse
                rx={4 + (i % 10)}
                ry={1 + (i % 3)}
                fill={i % 2 ? "#fceac1" : "#172c1d"}
                opacity=".16"
              />
              {i % 5 === 1 && (
                <path
                  d="M0 0l-6-8 6 4 1-11 2 10 5-4-6 9Z"
                  fill="#373c28"
                  opacity=".4"
                />
              )}
            </g>
          ))}
        </pattern>
        <g id="pine">
          <ellipse rx="28" ry="11" fill="#102f2a44" />
          <path d="M0 0V-43" stroke="#493727" strokeWidth="8" />
          <path
            d="M0 -80L-19 -49L-11 -51L-27 -31L-15 -34L-33 -13L-5 -8L32 -14L17 -34L27 -31L13 -52L18 -50Z"
            fill="#294736"
          />
          <path
            d="M0 -80L-19 -49L0 -57ZM-9 -47L-26 -30L3 -40ZM-13 -30L-31 -14L-6 -20L12 -28Z"
            fill={snow ? "#e1efee" : "#5c7046"}
          />
        </g>
      </defs>
      <rect width={WIDTH} height={HEIGHT} fill="url(#hill)" />
      {Array.from({ length: 75 }, (_, i) => (
        <ellipse
          key={i}
          cx={(i * 417) % WIDTH}
          cy={(i * i * 291) % HEIGHT}
          rx={80 + 11 * (i % 11)}
          ry={38 + (i % 6) * 9}
          opacity=".07"
          fill={i % 3 ? tones[1] : tones[0]}
        />
      ))}
      <path
        d={road}
        fill="none"
        stroke={tones[2]}
        strokeWidth="83"
        strokeLinejoin="round"
        opacity=".7"
      />
      <path
        d={road}
        fill="none"
        stroke="#4a3120"
        strokeWidth="2"
        strokeDasharray="13 12"
        opacity=".32"
      />
      <rect width={WIDTH} height={HEIGHT} fill="url(#scree)" />
      {ground === "ford" &&
        [
          [648, 218, 172],
          [648, 771, 172],
          [1240, 451, 189],
        ].map(([x, y, h]) => (
          <g key={y} transform={"translate(" + x + " " + y + ")"}>
            <rect width="135" height={h} fill="#896343" />
            {Array.from({ length: 13 }, (_, i) => (
              <path
                key={i}
                d={"M" + (5 + i * 10) + " 0v" + h}
                stroke="#c9a572"
                strokeWidth="7"
              />
            ))}
          </g>
        ))}
      {terrain[ground].map((a, i) => (
        <g key={i}>
          <Cover block={a} snow={snow} />
          {a.kind === "rock" &&
            [0, 1, 2].map((n) => (
              <use
                key={n}
                href="#pine"
                x={a.x + 21 + (n * (a.w - 40)) / 2}
                y={a.y + 16 + (n % 2) * 18}
              />
            ))}
        </g>
      ))}
      {!fort &&
        Array.from({ length: 70 }, (_, i) => (
          <use key={i} href="#pine" x={i * 31} y={i % 2 ? 10 : HEIGHT + 33} />
        ))}
      {Array.from({ length: 29 }, (_, i) => (
        <path
          key={"bank-" + i}
          d={
            "M" +
            ((i * 89) % WIDTH) +
            " " +
            ((i * 187) % HEIGHT) +
            " q-38 -15 -62 3 t-73 0"
          }
          fill="none"
          stroke={snow ? "#fff" : "#edcc94"}
          strokeWidth="2.5"
          opacity=".24"
        />
      ))}
      <rect
        width={WIDTH}
        height={HEIGHT}
        stroke="#20291e66"
        fill="none"
        strokeWidth="13"
      />
    </g>
  );
});

function Soldier({
  p,
  kind,
  hurt,
  hp,
  max,
  face,
}: {
  p: Point;
  kind: string;
  hurt: boolean;
  hp: number;
  max: number;
  face: number;
}) {
  const own = kind === "我",
    boss = kind === "将",
    coat = hurt ? "#fff" : own ? "#2f7e8a" : boss ? "#4f1832" : "#aa3f2e",
    scale = boss ? 1.38 : own ? 1.16 : 1;
  return (
    <g transform={"translate(" + p.x + " " + p.y + ") scale(" + scale + ")"}>
      <ellipse
        rx="24"
        ry="11"
        fill="#29211166"
        stroke={own ? "#ffed91" : "#452522"}
        strokeWidth={own ? 3 : 1}
      />
      <g
        transform={"scale(" + (face < 0 ? -1 : 1) + " 1)"}
        stroke="#302727"
        strokeWidth="2.3"
        strokeLinejoin="round"
      >
        <path d="M-7 -16L-12 -2H-5L1 -12L8 -1H16L9 -16Z" fill="#483629" />
        <path d="M-9 -36L-22 -9L-9 -15L9 -10L10 -35Z" fill={coat} />
        <path
          d="M-10 -32L-6 -12L10 -11L12 -33Z"
          fill={own ? "#a7bdb6" : "#64544a"}
        />
        <path
          d="M-11 -29L10 -27M-8 -23L10 -21M-8 -17L10 -15"
          strokeWidth="2"
          stroke="#302b2c"
        />
        <path d="M-11 -34L-8 -47L9 -47L12 -36L6 -30Z" fill="#f2c38b" />
        <path
          d="M-13 -40Q-14 -57 0 -56Q13 -55 14 -43L16 -39L-5 -42L-9 -32H-14Z"
          fill={own ? "#33454b" : "#5c4641"}
        />
        <path
          d="M1 -54Q-4 -68 -17 -54L-22 -51Q-17 -67 -6 -64Z"
          fill={own ? "#ffdc69" : "#f53326"}
        />
        <path
          d="M-8 -31L11 -25L17 -31"
          fill="none"
          stroke={coat}
          strokeWidth="6"
        />
        {kind === "弓" ? (
          <path
            d="M14 -52Q42 -31 20 -9L14 -52"
            fill="none"
            stroke="#c79f54"
            strokeWidth="3"
          />
        ) : kind === "卫" ? (
          <path
            d="M9 -35L29 -32L26 -13L13 -5L5 -19Z"
            fill="#ad7d44"
            stroke="#392624"
          />
        ) : kind === "枪" || boss ? (
          <path
            d="M-10 -3L48 -60L40 -45L33 -51L48 -60"
            fill="#f7f5d3"
            strokeWidth="3"
          />
        ) : (
          <path d="M13 -23L37 -53Q40 -38 18 -20Z" fill="#e4e9e1" />
        )}
      </g>
      {!own && (
        <>
          <rect x="-21" width="42" y="-74" height="5" fill="#391f1d" />
          <rect
            x="-20"
            width={(40 * hp) / max}
            y="-73"
            height="3"
            fill="#fc9270"
          />
          <text
            textAnchor="middle"
            y="-81"
            fontSize="15"
            fill="#fff4cc"
            stroke="#392920"
            strokeWidth="4"
            paintOrder="stroke"
          >
            {kind}
          </text>
        </>
      )}
    </g>
  );
}
export function viewport(b: Skirmish) {
  return {
    x: Math.min(WIDTH - 1024, Math.max(0, b.x - 512)),
    y: Math.min(HEIGHT - 488, Math.max(0, b.y - 244)),
  };
}
export function FieldUnits({ b, target }: { b: Skirmish; target?: Point }) {
  const goal = objective(b),
    view = viewport(b),
    m = missions[b.stage];
  const arrow = {
    x: Math.max(view.x + 53, Math.min(view.x + 970, goal.x)),
    y: Math.max(view.y + 64, Math.min(view.y + 440, goal.y)),
  };
  const left = b.enemies.filter((e) => e.hp),
    trace = traceAt(b.stage);
  return (
    <g>
      {!b.found && (
        <g transform={"translate(" + trace.x + " " + trace.y + ")"}>
          <path
            d="M0 -52L25 -24L0 4L-25 -24Z"
            fill="#145c50"
            stroke="#a3ffdb"
            strokeWidth="4"
          />
          <path d="M-10 -26h20m-10 -10v20" strokeWidth="5" stroke="#fdffd3" />
          <text
            textAnchor="middle"
            y="-64"
            fill="#d7ffe0"
            stroke="#182f31"
            paintOrder="stroke"
            strokeWidth="6"
            fontSize="17"
          >
            {trace.name}
          </text>
        </g>
      )}
      {m.goal === "beacon" &&
        m.points.slice(0, b.point + 1).map(([x, y], i) => (
          <g key={i} transform={"translate(" + (x - 30) + " " + (y + 12) + ")"}>
            <path
              d="M-24 0L-16 -44H17L24 0Z"
              fill="#776456"
              stroke="#40332e"
              strokeWidth="4"
            />
            <path d="M-20 -16H20M-18 -30H18" stroke="#c1ae8a" strokeWidth="5" />
            <path d="M-24 -38L-33 -59H33L24 -38Z" fill="#542e1e" />
            {i !== b.point && (
              <path
                d="M-20 -55Q-31 -79 -14 -90L-9 -77L0 -120Q38 -85 21 -55Z"
                fill="#ffb636"
                stroke="#cb4021"
                strokeWidth="6"
              />
            )}
          </g>
        ))}
      {m.goal === "raid" && b.point !== m.points.length - 1 && (
        <g transform={"translate(" + (goal.x - 33) + " " + goal.y + ")"}>
          <rect
            x="-36"
            y="-65"
            width="65"
            height="65"
            fill="#a5753a"
            stroke="#533821"
            strokeWidth="4"
          />
          <path
            d="M-40 -70L0 -102L35 -70ZM-35 -51H26V-34H-35Z"
            fill="#71401d"
            stroke="#ddb064"
            strokeWidth="4"
          />
        </g>
      )}
      <circle
        cx={goal.x}
        cy={goal.y}
        r="86"
        stroke="#fff9b2"
        strokeDasharray="10 6"
        strokeWidth="2"
        fill="#ffc43b38"
      />
      <g transform={"translate(" + goal.x + " " + goal.y + ")"}>
        <path d="M0 0V-93" stroke="#41251d" strokeWidth="5" />
        <path
          d="M0 -89L55 -83L39 -65L51 -54L0 -61Z"
          fill="#9b2e1b"
          stroke="#f7cc72"
          strokeWidth="2"
        />
      </g>
      {m.goal === "rescue" && (
        <g transform={"translate(" + b.ward.x + " " + b.ward.y + ")"}>
          <ellipse rx="17" ry="7" fill="#252e24a8" />
          <path
            d="M-12 0L-8 -29H6L11 0Z"
            fill="#b1c7be"
            stroke="#26453a"
            strokeWidth="3"
          />
          <circle
            cy="-35"
            r="10"
            fill="#f2c085"
            stroke="#414035"
            strokeWidth="3"
          />
          <path d="M-12 -40H12M-9 -26L9 -12" stroke="white" strokeWidth="6" />
          <text
            textAnchor="middle"
            y="-57"
            fontSize="16"
            fill="#e9f6e9"
            strokeWidth="5"
            paintOrder="stroke"
            stroke="#2a4f44"
          >
            {b.point ? "伤兵" : "待救"}
          </text>
        </g>
      )}
      {wardActive(b) && m.goal !== "rescue" && (
        <g transform={"translate(" + b.ward.x + " " + b.ward.y + ")"}>
          {m.goal === "escort" ? (
            <>
              <rect
                x="-35"
                y="-35"
                width="70"
                height="36"
                fill="#6a3e23"
                stroke="#40291d"
                strokeWidth="5"
              />
              <path
                d="M-33 -34Q-33 -69 -5 -49Q29 -67 32 -34Z"
                fill="#edbf74"
                stroke="#754f33"
                strokeWidth="4"
              />
              {[-21, 21].map((x) => (
                <circle
                  key={x}
                  cx={x}
                  r="12"
                  fill="#b88950"
                  stroke="#422719"
                  strokeWidth="6"
                />
              ))}
            </>
          ) : b.stage === 2 ? (
            <>
              <path
                d="M-26 0V-49H26V0M-35 -49L0 -65L35 -49Z"
                stroke="#583022"
                strokeWidth="6"
                fill="#974329"
              />
              <path
                d="M-16 -9L-10 -38H10L16 -9Z"
                fill="#d9a344"
                stroke="#74451d"
                strokeWidth="4"
              />
            </>
          ) : (
            <>
              <path
                d="M-60 -27L-42 3H39L60 -27Z"
                fill="#9e6037"
                stroke="#523b29"
                strokeWidth="6"
              />
              <path
                d="M-28 -30Q0 -81 28 -30Z"
                fill="#d9b67e"
                stroke="#754e27"
                strokeWidth="5"
              />
            </>
          )}
          <text
            y="-78"
            textAnchor="middle"
            fill="white"
            fontSize="17"
            stroke="#332a20"
            strokeWidth="5"
            paintOrder="stroke"
          >
            {m.goal === "escort" ? "粮车" : b.stage === 2 ? "钟楼" : "渡船"}
          </text>
        </g>
      )}
      {target && dist(target, b) > 12 && (
        <circle
          cx={target.x}
          cy={target.y}
          r="16"
          fill="#ffffff38"
          stroke="#fff5a0"
          strokeDasharray="6 2"
          strokeWidth="3"
        />
      )}
      {b.volley && (
        <g transform={"translate(" + b.volley.x + " " + b.volley.y + ")"}>
          <circle
            r="123"
            fill="#ff740c44"
            stroke="#a92b0e"
            strokeWidth="5"
            strokeDasharray="12 4"
          />
          <circle
            r={(123 * b.volley.time) / (b.hard ? 23 : 32)}
            fill="none"
            stroke="#ffe070"
            strokeWidth="6"
          />
          <text
            textAnchor="middle"
            y="-92"
            fontSize="22"
            fill="#fff2bd"
            stroke="#b02c13"
            strokeWidth="6"
            paintOrder="stroke"
          >
            闪 避
          </text>
        </g>
      )}
      {left.map(
        (e, i) =>
          e.wind > 0 && (
            <g key={i}>
              <path
                d={"M" + e.x + " " + e.y + "L" + e.aim.x + " " + e.aim.y}
                stroke="#a2241b"
                strokeWidth={e.kind === "弓" ? 4 : 18}
                opacity=".64"
              />
              <circle
                cx={e.aim.x}
                cy={e.aim.y}
                r={e.kind === "弓" ? 23 : 68}
                fill="#ec31102b"
                stroke="#f14424"
                strokeWidth="3"
              />
            </g>
          ),
      )}
      {left.map((e, i) => (
        <Soldier
          key={i}
          p={e}
          kind={e.kind}
          hp={e.hp}
          max={e.max}
          hurt={!!e.hurt}
          face={b.x - e.x}
        />
      ))}
      <Soldier
        p={b}
        kind="我"
        hp={b.hp}
        max={b.maxHp}
        hurt={!!b.hurt}
        face={Math.cos(b.angle)}
      />
      {(b.guard > 0 || b.dodge > 0) && (
        <circle
          cx={b.x}
          cy={b.y - 25}
          r="51"
          stroke="#fff3b6"
          strokeWidth="5"
          fill="#fed67940"
        />
      )}
      {b.slash > 6 && (
        <g
          transform={
            "translate(" +
            b.x +
            " " +
            (b.y - 18) +
            ") rotate(" +
            (b.angle * 180) / Math.PI +
            ") scale(" +
            reach(b) / 100 +
            ")"
          }
        >
          <path
            d="M0 -100Q174 0 -12 98Q202 0 0 -100"
            stroke="#fff7c4"
            strokeWidth="4"
            fill="#fbe276"
          />
        </g>
      )}
      {b.shots.map((a, i) => (
        <path
          key={i}
          d={
            "M" + a.x + " " + (a.y - 22) + "l" + -a.vx * 1.8 + " " + -a.vy * 1.8
          }
          stroke={a.friendly ? "#fff5bd" : "#991c16"}
          strokeWidth="5"
        />
      ))}
      {m.ground === "snow" &&
        Array.from({ length: 58 }, (_, i) => (
          <ellipse
            key={i}
            cx={view.x + ((i * 193 + b.clock * 2) % 1024)}
            cy={view.y + ((i * 127 + b.clock * (2 + (i % 3))) % 488)}
            rx={1 + (i % 3)}
            ry="2"
            fill="#ffffffbe"
          />
        ))}
      {m.ground === "camp" && (
        <rect
          x={view.x}
          y={view.y}
          width="1024"
          height="488"
          fill="#2a205423"
        />
      )}
      {dist(arrow, goal) > 5 && (
        <g transform={"translate(" + arrow.x + " " + arrow.y + ")"}>
          <circle r="21" fill="#633115" stroke="#ffe897" strokeWidth="2" />
          <path
            d="M14 0L-9 -10L-4 0L-9 10Z"
            fill="#ffed9f"
            transform={
              "rotate(" +
              (Math.atan2(goal.y - arrow.y, goal.x - arrow.x) * 180) / Math.PI +
              ")"
            }
          />
        </g>
      )}
    </g>
  );
}
export function Radar({ b }: { b: Skirmish }) {
  const v = viewport(b);
  return (
    <svg
      viewBox={"0 0 " + WIDTH + " " + HEIGHT}
      aria-label="全图，金色为目标，蓝色为自己"
    >
      <rect width={WIDTH} height={HEIGHT} fill="#141e1b" />
      {terrain[missions[b.stage].ground].map((a, i) => (
        <rect
          key={i}
          x={a.x}
          y={a.y}
          width={a.w}
          height={a.h}
          fill={a.kind === "water" ? "#4c9190" : "#867862"}
        />
      ))}
      <rect
        x={v.x}
        y={v.y}
        width="1024"
        height="488"
        stroke="#ddd2ba"
        strokeWidth="10"
        fill="#ffffff18"
      />
      {missions[b.stage].points.map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r={i === b.point ? 83 : 34}
          fill={b.point === i ? "#ffdb63" : "#c0b893"}
        />
      ))}
      {b.enemies.map(
        (e, i) =>
          e.hp > 0 && (
            <circle key={i} cx={e.x} cy={e.y} r="43" fill="#ff7061" />
          ),
      )}
      {b.capacity > 0 && (
        <rect
          x={b.ward.x - 48}
          y={b.ward.y - 48}
          width="96"
          height="96"
          fill="white"
        />
      )}
      {!b.found && (
        <path
          d="M0 -77L65 0L0 77L-65 0Z"
          transform={
            "translate(" + traceAt(b.stage).x + " " + traceAt(b.stage).y + ")"
          }
          fill="#51edab"
          stroke="white"
          strokeWidth="9"
        />
      )}
      <circle
        cx={b.x}
        cy={b.y}
        r="58"
        fill="#58e1ff"
        stroke="#eaeed3"
        strokeWidth="14"
      />
    </svg>
  );
}
