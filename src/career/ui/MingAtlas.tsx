import { Compass, MapPin, Flag, House } from "lucide-react";
import { lands } from "../journey";
import { regiments, unit } from "../campLife";

// Schematic of the two metropolitan regions and thirteen civil commissions.
const areas: [number, number, string][] = [
  [
    467,
    99,
    "388,81 413,62 445,69 471,44 510,33 547,44 574,31 584,53 558,69 555,92 534,107 509,100 491,117 499,142 465,164 450,200 423,188 432,154 412,139 419,106",
  ],
  [
    567,
    293,
    "518,226 548,242 575,217 605,228 628,255 651,291 673,302 644,313 671,329 655,344 630,334 600,356 571,341 553,354 524,329 489,311 504,288 488,267 506,250",
  ],
  [
    533,
    184,
    "499,142 543,139 562,163 601,148 648,146 637,163 606,170 600,190 582,190 575,217 548,242 518,226 483,218 450,200 465,164",
  ],
  [
    377,
    145,
    "388,81 419,106 412,139 432,154 423,188 388,191 351,218 324,202 344,176 342,141 354,112 345,95",
  ],
  [
    427,
    238,
    "351,218 388,191 423,188 450,200 483,218 518,226 506,250 488,267 504,288 476,292 455,278 430,298 399,272 371,260",
  ],
  [
    269,
    202,
    "34,65 75,55 121,83 161,87 200,128 235,116 244,145 275,147 270,104 306,108 310,97 345,95 354,112 342,141 344,176 324,202 351,218 371,260 342,270 287,247 251,271 217,232 172,220 190,190 160,148 115,143 86,109 37,101",
  ],
  [
    237,
    325,
    "172,220 217,232 251,271 287,247 342,270 323,291 337,328 314,360 276,351 252,381 211,375 197,402 165,371 171,336 137,311 155,283 139,254",
  ],
  [
    408,
    359,
    "342,270 371,260 399,272 430,298 455,278 476,292 504,288 489,311 524,329 491,340 468,378 475,410 448,444 411,432 382,450 360,412 376,389 337,371 314,360 337,328 323,291",
  ],
  [
    516,
    397,
    "524,329 553,354 571,341 582,365 550,403 537,441 516,468 491,450 448,444 475,410 468,378 491,340",
  ],
  [
    619,
    370,
    "571,341 600,356 630,334 655,344 635,355 662,358 656,377 644,390 639,416 609,424 582,399 582,365",
  ],
  [
    572,
    441,
    "582,365 582,399 609,424 639,416 625,439 605,455 590,476 562,496 548,472 516,468 537,441 550,403",
  ],
  [
    463,
    494,
    "411,432 448,444 491,450 516,468 548,472 562,496 526,512 500,524 472,516 463,528 439,532 411,553 402,571 387,558 399,539 394,513 417,487",
  ],
  [
    346,
    479,
    "382,450 411,432 417,487 394,513 399,539 367,530 346,540 314,509 278,494 284,460 322,443 360,412",
  ],
  [
    198,
    467,
    "197,402 211,375 252,381 244,413 271,426 284,460 278,494 236,504 213,532 191,521 161,533 142,501 110,494 132,458 122,426 150,408 165,371",
  ],
  [
    303,
    400,
    "252,381 276,351 314,360 337,371 376,389 360,412 322,443 284,460 271,426 244,413",
  ],
];
export function MingAtlas({
  index,
  pick,
  military,
  home,
  travel,
  target,
  residence,
}: {
  index: number;
  pick: (n: number) => void;
  military: boolean;
  home: number;
  travel?: boolean;
  target?: number;
  residence?: number;
}) {
  const region = lands[index],
    Icon = military ? Flag : MapPin;
  return (
    <section className="ming-atlas">
      <div className="map-head">
        <div>
          <small>山 河 舆 图　／　两京十三布政司</small>
          <h2>{travel ? "驿路行程" : military ? "择营投军" : "择定籍贯"}</h2>
        </div>
        <Compass size={44} strokeWidth={1.1} />
      </div>
      <svg
        viewBox="0 0 735 614"
        className="atlas-land"
        aria-label="明代两京十三省示意图"
      >
        <defs>
          <pattern
            id="tide31"
            width="32"
            height="14"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M0 7Q8 1 16 7T32 7"
              fill="none"
              stroke="#ddb874"
              opacity=".14"
            />
          </pattern>
          <g id="hill31" fill="#142e2c88" stroke="#b7a578" strokeWidth="1">
            <path d="M0 19l15-17 9 10 5-5 14 14M10 20l6-13 4 7 3-1 4 6" />
          </g>
          <filter id="grain31">
            <feTurbulence
              baseFrequency=".41"
              numOctaves="3"
              stitchTiles="stitch"
            />
          </filter>
        </defs>
        <rect width="735" height="614" fill="url(#tide31)" />
        <path
          d="M574 31L610 12L688 6L710 50L673 86L635 117L640 85L656 62L619 76L584 53Z"
          fill="#324841"
          stroke="#ab9b73"
        />
        <g fill="#b3ad8d" fontSize="15" letterSpacing="4">
          <text x="606" y="45">
            辽东
          </text>
          <text x="248" y="50">
            塞 北
          </text>
          <text x="28" y="268">
            西 番 诸 卫
          </text>
          <text x="671" y="455">
            东海
          </text>
          <text x="485" y="581">
            南 海
          </text>
        </g>
        {areas.map(([x, y, points], i) => (
          <g
            key={i}
            role="button"
            aria-label={lands[i][0]}
            aria-pressed={i === index}
            tabIndex={0}
            onClick={() => pick(i)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                pick(i);
              }
            }}
            className="prefecture"
          >
            <polygon
              points={points}
              fill={
                ["#486454", "#375652", "#506854", "#375c56", "#675e45"][i % 5]
              }
            />
            {i === 11 && (
              <path
                d="M370 565L392 574L381 596L357 599L346 580Z"
                fill="#665f48"
              />
            )}
            <text x={x} y={y} textAnchor="middle">
              {lands[i][0]}
            </text>
            <circle
              cx={x}
              cy={y + 12}
              r={index === i ? 5 : 2.6}
              fill={index === i ? "#fff3b4" : "#e6ca8c"}
            />
          </g>
        ))}
        <g pointerEvents="none">
          <path
            d="M167 191Q253 203 252 152L257 115Q303 87 324 130L310 206Q341 251 389 221T483 211L543 159M191 309Q244 344 279 327T365 320Q403 359 440 334T492 353Q516 317 558 323T645 307"
            fill="none"
            stroke="#92cebb"
            opacity=".62"
            strokeWidth="2"
          />
          {[
            [104, 98],
            [159, 202],
            [229, 158],
            [321, 267],
            [189, 348],
            [159, 425],
            [303, 364],
            [346, 287],
            [373, 404],
            [531, 277],
            [486, 343],
            [569, 381],
            [299, 495],
            [416, 139],
            [480, 238],
            [524, 80],
            [599, 251],
          ].map(([x, y]) => (
            <use key={x} href="#hill31" x={x} y={y} opacity=".65" />
          ))}
          {travel &&
            areas.map(([x, y], i) =>
              home === i || target === i ? (
                <g key={i} transform={"translate(" + x + "," + (y - 31) + ")"}>
                  <circle
                    r={16}
                    fill={target === i ? "#99371f" : "#1a3935"}
                    stroke="#f4ce88"
                    strokeWidth={2}
                  />
                  <text y={6} textAnchor="middle" fontSize={17} fill="#ffecb7">
                    {home === i && target === i
                      ? "同"
                      : home === i
                        ? "驻"
                        : "考"}
                  </text>
                </g>
              ) : null,
            )}
          {travel && residence !== undefined && areas[residence] && (
            <g
              role="img"
              aria-label={"自宅位于" + lands[residence][0]}
              transform={
                "translate(" +
                (areas[residence][0] +
                  (residence === home || residence === target ? 33 : 0)) +
                "," +
                (areas[residence][1] - 31) +
                ")"
              }
            >
              <circle r={15} fill="#833d29" stroke="#ffe4ac" strokeWidth={2} />
              <House x={-10} y={-10} width={20} height={20} color="#ffe7b2" />
            </g>
          )}
          <rect width="735" height="614" filter="url(#grain31)" opacity=".11" />
          {(travel || military) && index !== home && (
            <path
              d={
                "M" +
                areas[home][0] +
                " " +
                (areas[home][1] + 12) +
                "Q365 254 " +
                areas[index][0] +
                " " +
                (areas[index][1] + 12)
              }
              fill="none"
              stroke="#ffdb8e"
              strokeDasharray="6 6"
              strokeWidth="2.8"
            />
          )}
        </g>
      </svg>
      <div className="map-foot">
        <Icon size={23} />
        <div>
          <b>
            {region[0]}
            {!travel &&
              "　·　" + (military ? region[4] + "营" : region[1] + "县")}
          </b>
          <small>
            {travel
              ? target === home
                ? "同 · 本人和考地同省　　请核对右侧城名"
                : target === undefined
                  ? "驻 · 所在地　　虚线 · 拟定路线"
                  : "驻 · 所在地　　考 · 下场考试所在省　　虚线 · 拟定路线"
              : military
                ? region[5] + "　／　" + regiments[unit(index)].join(" · ")
                : region[2] +
                  "府　→　" +
                  region[3] +
                  "贡院　→　京师　·　跨城次月抵达"}
          </small>
        </div>
      </div>
    </section>
  );
}
