import BrandMark from "./BrandMark";

export default function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-mono text-[1.05rem] font-bold leading-none tracking-[0.18em] text-bone sm:gap-2.5 sm:text-[1.15rem] ${className}`}>
      <BrandMark className="h-[18px] w-auto sm:h-[21px]" />
      <span>BEEPER</span>
    </span>
  );
}
