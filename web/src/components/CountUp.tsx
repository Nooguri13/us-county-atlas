import { useEffect, useRef, useState } from 'react';

export default function CountUp({ to, format = (v: number) => Math.round(v).toLocaleString(), ms = 1400 }: { to: number; format?: (v: number) => string; ms?: number }) {
  const [v, setV] = useState(0);
  const start = useRef<number | null>(null);
  useEffect(() => {
    let raf = 0;
    start.current = null;
    const step = (t: number) => {
      if (start.current === null) start.current = t;
      const k = Math.min(1, (t - start.current) / ms);
      setV(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <>{format(v)}</>;
}
