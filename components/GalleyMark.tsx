type GalleyMarkProps = {
  className?: string;
  title?: string;
};

/** Gold Galley mark (SVG) for compact / collapsed chrome. */
export function GalleyMark({
  className,
  title = "Galley Order",
}: GalleyMarkProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 185 210"
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <title>{title}</title>
      <path
        fill="currentColor"
        d="M 90.5 5 L 107.5 14 L 147.5 38 L 152.5 40 L 173.5 53 L 177 54 Q 177.5 56.9 174.5 58 L 169.5 60 L 160.5 66 L 157.5 66 L 137.5 54 L 132.5 52 L 130.5 50 L 125.5 48 L 123.5 46 L 118.5 44 L 111.5 39 L 106.5 37 L 104.5 35 L 99.5 33 L 92.5 28 L 89.5 28 L 87.5 30 L 82.5 32 L 75.5 37 L 63.5 43 L 56.5 48 L 51.5 50 L 24 66.5 L 24 95 L 41 95 L 41 76.5 L 42.5 75 L 91.5 47 L 105.5 56 L 136.5 73 L 141 76.5 L 129.5 84 L 123.5 87 L 120.5 87 L 95.5 72 L 90.5 70 L 70.5 82 L 65.5 84 L 63.5 86 L 60 87 L 60 122.5 L 61.5 123 L 86.5 138 L 91.5 140 L 116.5 125 L 122 123 L 122 115.5 L 121.5 115 L 78 115 L 78 95 L 177 95 L 177 156 L 173.5 157 L 152.5 170 L 147.5 172 L 145.5 174 L 140.5 176 L 126.5 185 L 90.5 205 L 60.5 187 L 48.5 181 L 41.5 176 L 22.5 166 L 15.5 161 L 5 156 Q 4.5 153.1 7.5 152 L 12.5 150 L 21.5 144 L 24.5 144 L 44.5 156 L 49.5 158 L 51.5 160 L 56.5 162 L 63.5 167 L 68.5 169 L 70.5 171 L 75.5 173 L 82.5 178 L 87.5 180 L 89.5 182 L 92.5 182 L 99.5 177 L 111.5 171 L 118.5 166 L 123.5 164 L 125.5 162 L 130.5 160 L 158 143.5 L 158 115 L 141 115 L 141 133.5 L 139.5 135 L 90.5 163 L 69.5 150 L 50.5 140 L 41 133.5 L 41 115 L 5 115 L 5 54 L 15.5 49 L 22.5 44 L 41.5 34 L 48.5 29 L 53.5 27 L 55.5 25 L 60.5 23 L 90.5 5 Z"
      />
    </svg>
  );
}
