/**
 * WeekPreview component - Visual work schedule preview
 */

import React from 'react';
import type { WorkConfig } from '@core/types';

interface WeekPreviewProps {
  config: WorkConfig;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

function WeekPreview({ config }: WeekPreviewProps): React.ReactElement {
  const parseTime = (time: string): number => {
    const [hours, minutes] = time.split(':').map(Number);
    return (hours ?? 0) + (minutes ?? 0) / 60;
  };

  const workStart = parseTime(config.work_start);
  const workEnd = parseTime(config.work_end);

  const isWorkHour = (day: number, hour: number): boolean => {
    if (!config.work_days.includes(day)) return false;
    return hour >= workStart && hour < workEnd;
  };

  const isBreakHour = (hour: number): boolean => {
    for (const brk of config.breaks) {
      const breakStart = parseTime(brk.start);
      const breakEnd = parseTime(brk.end);
      if (hour >= breakStart && hour < breakEnd) return true;
    }
    return false;
  };

  const getBreakName = (hour: number): string | null => {
    for (const brk of config.breaks) {
      const breakStart = parseTime(brk.start);
      const breakEnd = parseTime(brk.end);
      if (hour >= breakStart && hour < breakEnd) return brk.name;
    }
    return null;
  };

  const getCellClass = (day: number, hour: number): string => {
    if (!config.work_days.includes(day)) return 'cell-off';
    if (isBreakHour(hour)) return 'cell-break';
    if (isWorkHour(day, hour)) return 'cell-work';
    return 'cell-off';
  };

  // Only show hours from 6 AM to 10 PM for brevity
  const visibleHours = HOURS.filter(h => h >= 6 && h <= 22);

  return (
    <div className="week-preview">
      <div className="week-preview-header">
        <div className="hour-label"></div>
        {DAYS.map((day, index) => (
          <div
            key={day}
            className={`day-label ${config.work_days.includes(index) ? 'work-day' : ''}`}
          >
            {day}
          </div>
        ))}
      </div>
      <div className="week-preview-grid">
        {visibleHours.map(hour => (
          <div key={hour} className="hour-row">
            <div className="hour-label">{hour.toString().padStart(2, '0')}:00</div>
            {DAYS.map((_, dayIndex) => {
              const cellClass = getCellClass(dayIndex, hour);
              const breakName = isBreakHour(hour) && config.work_days.includes(dayIndex)
                ? getBreakName(hour)
                : null;
              return (
                <div
                  key={`${dayIndex}-${hour}`}
                  className={`week-cell ${cellClass}`}
                  title={breakName || undefined}
                >
                  {breakName && hour === parseTime(config.breaks[0]?.start ?? '12:00') && (
                    <span className="break-label">{breakName}</span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="week-preview-legend">
        <span className="legend-item">
          <span className="legend-color cell-work"></span> Work
        </span>
        <span className="legend-item">
          <span className="legend-color cell-break"></span> Break
        </span>
        <span className="legend-item">
          <span className="legend-color cell-off"></span> Off
        </span>
      </div>
    </div>
  );
}

export default WeekPreview;
