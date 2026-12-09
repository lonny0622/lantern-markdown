import type { RefObject } from 'react';

import type { Theme } from '../../platform/contract';
import { Button, Notice, TextInput } from '../../ui/primitives';
import type { Appearance } from '../appearance';

type AppearanceState = ReturnType<Appearance['getSnapshot']>;

const CHOICES: ReadonlyArray<{ value: Theme; label: string; description: string }> = [
  { value: 'light', label: '浅色', description: '始终使用浅色' },
  { value: 'dark', label: '深色', description: '始终使用深色' },
  { value: 'system', label: '跟随系统', description: '随系统外观变化' },
];

interface AppearanceDialogProps {
  dialog: RefObject<HTMLDialogElement | null>;
  appearance: Appearance;
  state: AppearanceState;
  onClose: () => void;
}

function describeIssue(issue: NonNullable<AppearanceState['issue']>): string {
  switch (issue.code) {
    case 'preferencesDamaged':
      return '外观偏好已损坏。选择主题时会先备份原文件，再恢复保存。';
    case 'recoveryIncompatible':
      return '偏好文件来自不兼容的版本。请使用兼容版本打开原配置，再重试读取。';
    case 'timeout':
      return '读取外观偏好超时，暂时跟随系统。';
    default:
      return issue.operation === 'read'
        ? '无法读取外观偏好，暂时跟随系统。'
        : '未能保存，已恢复上次外观。';
  }
}

export function AppearanceDialog({ dialog, appearance, state, onClose }: AppearanceDialogProps) {
  return (
    <dialog
      className="workspace-dialog appearance"
      ref={dialog}
      aria-labelledby="appearance-title"
      onClose={onClose}
    >
      <div className="appearance__heading">
        <h2 id="appearance-title">外观设置</h2>
        <form method="dialog">
          <Button type="submit" variant="outline">
            完成
          </Button>
        </form>
      </div>
      <fieldset
        className="appearance__choices"
        disabled={state.isReading || state.issue?.code === 'recoveryIncompatible'}
      >
        <legend>主题</legend>
        <div className="appearance__options">
          {CHOICES.map(({ value, label, description }) => (
            <label
              className={
                state.choice === value
                  ? 'appearance__choice appearance__choice--selected'
                  : 'appearance__choice'
              }
              key={value}
            >
              <input
                type="radio"
                name="appearance"
                value={value}
                checked={state.choice === value}
                onChange={() => appearance.select(value)}
              />
              <span>
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="appearance__preview">
        <span>输入预览</span>
        <TextInput placeholder="试输入中文或 Markdown" />
      </label>
      <div aria-live="polite">
        {state.issue ? (
          <Notice kind="error">
            <span>{describeIssue(state.issue)}</span>
            <Button
              variant="outline"
              disabled={state.isReading}
              onClick={() => void appearance.retry()}
            >
              重试
            </Button>
          </Notice>
        ) : (
          <Notice>
            {state.isSaving
              ? '正在保存外观…'
              : `当前使用${state.effective === 'dark' ? '深色' : '浅色'}外观`}
          </Notice>
        )}
      </div>
    </dialog>
  );
}
