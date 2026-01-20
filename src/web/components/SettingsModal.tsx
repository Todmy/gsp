/**
 * SettingsModal - Work schedule and estimator configuration
 */

import React, { useState, useEffect } from 'react';
import { useConfig } from '../hooks/useConfig';
import type { Break } from '@core/types';

interface SettingsModalProps {
  onClose: () => void;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function SettingsModal({ onClose }: SettingsModalProps): React.ReactElement {
  const { config, loading, updateConfig } = useConfig();

  const [workStart, setWorkStart] = useState('09:00');
  const [workEnd, setWorkEnd] = useState('18:00');
  const [workDays, setWorkDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [breaks, setBreaks] = useState<Break[]>([]);
  const [baseMinutes, setBaseMinutes] = useState(15);
  const [minutesPer10Lines, setMinutesPer10Lines] = useState(1);
  const [maxMinutes, setMaxMinutes] = useState(240);
  const [randomOffset, setRandomOffset] = useState(3);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (config) {
      setWorkStart(config.work_start);
      setWorkEnd(config.work_end);
      setWorkDays(config.work_days);
      setBreaks(config.breaks);
      setBaseMinutes(config.base_minutes);
      setMinutesPer10Lines(config.minutes_per_10_lines);
      setMaxMinutes(config.max_minutes);
      setRandomOffset(config.random_offset_minutes);
    }
  }, [config]);

  const toggleDay = (day: number): void => {
    if (workDays.includes(day)) {
      setWorkDays(workDays.filter((d) => d !== day));
    } else {
      setWorkDays([...workDays, day].sort());
    }
  };

  const addBreak = (): void => {
    setBreaks([...breaks, { name: 'Break', start: '12:00', end: '13:00' }]);
  };

  const removeBreak = (index: number): void => {
    setBreaks(breaks.filter((_, i) => i !== index));
  };

  const updateBreak = (index: number, field: keyof Break, value: string): void => {
    const newBreaks = [...breaks];
    const brk = newBreaks[index];
    if (brk) {
      newBreaks[index] = { ...brk, [field]: value };
      setBreaks(newBreaks);
    }
  };

  const handleSave = async (): Promise<void> => {
    setSaving(true);
    setError(null);

    try {
      await updateConfig({
        work_start: workStart,
        work_end: workEnd,
        work_days: workDays,
        breaks,
        base_minutes: baseMinutes,
        minutes_per_10_lines: minutesPer10Lines,
        max_minutes: maxMinutes,
        random_offset_minutes: randomOffset,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal" onClick={(e) => e.stopPropagation()}>
          <div className="loading">Loading...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '40rem' }}>
        <div className="modal-header">
          <h2>Settings</h2>
          <button className="modal-close" onClick={onClose}>
            &times;
          </button>
        </div>

        {error && <div className="error">{error}</div>}

        <h3 style={{ fontSize: '1rem', marginBottom: '1rem', color: '#e2e8f0' }}>Work Schedule</h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div className="form-group">
            <label className="form-label">Work Start</label>
            <input
              type="time"
              className="form-input"
              value={workStart}
              onChange={(e) => setWorkStart(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Work End</label>
            <input
              type="time"
              className="form-input"
              value={workEnd}
              onChange={(e) => setWorkEnd(e.target.value)}
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Work Days</label>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {DAYS.map((day, index) => (
              <button
                key={day}
                className={`btn btn-small ${workDays.includes(index) ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => toggleDay(index)}
                type="button"
              >
                {day}
              </button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">
            Breaks
            <button
              className="btn btn-small btn-secondary"
              style={{ marginLeft: '0.5rem' }}
              onClick={addBreak}
              type="button"
            >
              + Add
            </button>
          </label>
          {breaks.map((brk, index) => (
            <div key={index} style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem', alignItems: 'center' }}>
              <input
                type="text"
                className="form-input"
                value={brk.name}
                onChange={(e) => updateBreak(index, 'name', e.target.value)}
                placeholder="Name"
                style={{ flex: 1 }}
              />
              <input
                type="time"
                className="form-input"
                value={brk.start}
                onChange={(e) => updateBreak(index, 'start', e.target.value)}
                style={{ width: '7rem' }}
              />
              <span style={{ color: '#94a3b8' }}>to</span>
              <input
                type="time"
                className="form-input"
                value={brk.end}
                onChange={(e) => updateBreak(index, 'end', e.target.value)}
                style={{ width: '7rem' }}
              />
              <button
                className="btn btn-small btn-danger"
                onClick={() => removeBreak(index)}
                type="button"
              >
                &times;
              </button>
            </div>
          ))}
        </div>

        <h3 style={{ fontSize: '1rem', margin: '1.5rem 0 1rem', color: '#e2e8f0' }}>Duration Estimation</h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div className="form-group">
            <label className="form-label">Base Duration (minutes)</label>
            <input
              type="number"
              className="form-input"
              value={baseMinutes}
              onChange={(e) => setBaseMinutes(parseInt(e.target.value, 10) || 0)}
              min="1"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Minutes per 10 lines</label>
            <input
              type="number"
              className="form-input"
              value={minutesPer10Lines}
              onChange={(e) => setMinutesPer10Lines(parseInt(e.target.value, 10) || 0)}
              min="0"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Max Duration (minutes)</label>
            <input
              type="number"
              className="form-input"
              value={maxMinutes}
              onChange={(e) => setMaxMinutes(parseInt(e.target.value, 10) || 0)}
              min="1"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Random Offset (± minutes)</label>
            <input
              type="number"
              className="form-input"
              value={randomOffset}
              onChange={(e) => setRandomOffset(parseInt(e.target.value, 10) || 0)}
              min="0"
            />
          </div>
        </div>

        <div className="form-actions">
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default SettingsModal;
