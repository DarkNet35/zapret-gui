import React, { useEffect, useState } from 'react';
import { FolderOpen, Save } from 'lucide-react';
import type { UserListKey } from '../../shared/types';

interface Props {
  notify: (ok: boolean, message: string) => void;
}

const LIST_FILES: { key: UserListKey; name: string; file: string; desc: string }[] = [
  {
    key: 'list-general-user',
    name: 'Домены для обхода',
    file: 'list-general-user.txt',
    desc: 'Добавляйте по одному домену на строку — поддомены подхватываются автоматически.',
  },
  {
    key: 'list-exclude-user',
    name: 'Исключения доменов',
    file: 'list-exclude-user.txt',
    desc: 'Сайты, которые не нужно пропускать через обход.',
  },
  {
    key: 'ipset-exclude-user',
    name: 'Исключения IP',
    file: 'ipset-exclude-user.txt',
    desc: 'IP-адреса и подсети CIDR, исключённые из фильтрации.',
  },
  {
    key: 'targets',
    name: 'Цели для тестов',
    file: 'targets.txt',
    desc: 'Адреса сервисов, которые проверяет «Автоподбор».',
  },
];

export const ListsTab: React.FC<Props> = ({ notify }) => {
  const [activeKey, setActiveKey] = useState<UserListKey>('list-general-user');
  const [content, setContent] = useState('');
  const [savedContent, setSavedContent] = useState('');
  const [filePath, setFilePath] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await window.zapretAPI.readUserList(activeKey);
      setContent(res.content);
      setSavedContent(res.content);
      setFilePath(res.filePath);
    })();
  }, [activeKey]);

  const isDirty = content !== savedContent;
  const activeMeta = LIST_FILES.find((t) => t.key === activeKey)!;
  const lineCount = content ? content.split(/\r?\n/).length : 0;

  const handleSave = async () => {
    setSaving(true);
    const res = await window.zapretAPI.writeUserList(activeKey, content);
    if (res.ok) setSavedContent(content);
    notify(res.ok, res.message);
    setSaving(false);
  };

  return (
    <div className="flex h-full w-full flex-col gap-4 p-5 min-h-0">
      {/* Top Segmented Tabs + Open Folder */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap rounded-xl p-1 border"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          {LIST_FILES.map((item) => {
            const active = item.key === activeKey;
            return (
              <button
                key={item.key}
                onClick={() => setActiveKey(item.key)}
                className="rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer"
                style={{
                  background: active ? 'var(--bg-hover)' : 'transparent',
                  color: active ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                {item.name}
              </button>
            );
          })}
        </div>

        <button
          onClick={() => window.zapretAPI.openFolder('lists')}
          className="tactile inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-[13px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <FolderOpen className="size-4" />
          Открыть папку lists
        </button>
      </div>

      {/* Editor Surface */}
      <div
        className="flex flex-1 flex-col min-h-0 rounded-2xl border overflow-hidden"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-4 border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <div className="text-[14px] font-medium text-white">{activeMeta.desc}</div>
            <div className="mt-0.5 font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {filePath} · {lineCount} строк
            </div>
          </div>

          <button
            disabled={saving || !isDirty}
            onClick={handleSave}
            className="tactile inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-[13px] font-semibold text-zinc-950 cursor-pointer disabled:opacity-35"
          >
            <Save className="size-4" />
            {saving ? 'Сохранение…' : isDirty ? 'Сохранить' : 'Сохранено'}
          </button>
        </div>

        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          spellCheck={false}
          className="flex-1 w-full resize-none border-0 p-5 font-mono-code text-[13px] leading-relaxed text-white outline-none"
          style={{ background: 'var(--bg-input)' }}
        />
      </div>
    </div>
  );
};
