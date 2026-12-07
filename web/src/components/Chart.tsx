import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';

export default function Chart({ option, height = 320, onClick }: { option: EChartsOption; height?: number; onClick?: (p: any) => void }) {
  return (
    <ReactECharts
      option={{ textStyle: { fontFamily: 'Public Sans, system-ui, sans-serif' }, animationDuration: 500, ...option }}
      notMerge
      lazyUpdate
      style={{ height, width: '100%' }}
      onEvents={onClick ? { click: onClick } : undefined}
    />
  );
}
