import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { useDark } from '../lib/theme';

export default function Chart({ option, height = 320, onClick }: { option: EChartsOption; height?: number; onClick?: (p: any) => void }) {
  const dark = useDark();
  return (
    <ReactECharts
      option={{ textStyle: { fontFamily: 'Public Sans, system-ui, sans-serif', ...(dark ? { color: '#c9d6e6' } : {}) }, animationDuration: 500, ...(dark ? { backgroundColor: 'transparent' } : {}), ...(dark ? { legend: { textStyle: { color: '#c9d6e6' } } } : {}), ...option }}
      theme={dark ? 'dark' : undefined}
      key={dark ? 'd' : 'l'}
      notMerge
      lazyUpdate
      style={{ height, width: '100%' }}
      onEvents={onClick ? { click: onClick } : undefined}
    />
  );
}
