'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

type Settings = {
  authentication: string;
  disabled: boolean;
  signInScopes: string[];
  serviceScopes: string[];
  resources: string[];
  isAdmin: boolean;
};

const SIGN_IN_OPTIONS = [
  { label: 'OpenID 身分識別', value: 'openid' },
  { label: '基本資料', value: 'profile' },
  { label: '電子郵件', value: 'email' },
  { label: 'Refresh token', value: 'offline_access' },
];
const SERVICE_OPTIONS = [{ label: '讀取使用者目錄', value: 'users:read' }];
const IAM_OPTIONS = [
  { label: '管理 IAM 使用者', value: 'iam:users:write' },
  { label: '管理 IAM 客戶端', value: 'iam:clients:manage' },
];

export function ClientCredentialsSetup({
  clientId,
  settings,
}: {
  clientId: string;
  settings: Settings;
}) {
  const [signInScopes, setSignInScopes] = useState(settings.signInScopes);
  const [serviceScopes, setServiceScopes] = useState(settings.serviceScopes);
  const [isSaving, setIsSaving] = useState(false);
  const queryClient = useQueryClient();

  const save = async (body: Record<string, unknown>) => {
    setIsSaving(true);
    try {
      const response = await fetch(
        `/api/clients/${encodeURIComponent(clientId)}`,
        {
          body: JSON.stringify(body),
          headers: { 'Content-Type': 'application/json' },
          method: 'PATCH',
        },
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      await queryClient.invalidateQueries({
        queryKey: ['oauth-client-settings', clientId],
      });
      toast.success('權限設定已更新');
    } catch (error) {
      toast.error('無法更新權限設定', {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const toggle = (current: string[], value: string, checked: boolean) =>
    checked ? [...current, value] : current.filter((scope) => scope !== value);

  return (
    <section className="space-y-8 border-t pt-8">
      <div className="space-y-3">
        <h2 className="text-2xl font-semibold tracking-tight">
          使用者登入權限
        </h2>
        <p className="text-muted-foreground text-sm">
          決定應用程式可以向登入的使用者要求哪些資訊。
        </p>
        {SIGN_IN_OPTIONS.map(({ value, label }) => (
          <label className="flex items-center gap-2 text-sm" key={value}>
            <input
              checked={signInScopes.includes(value)}
              disabled={value === 'openid' || isSaving}
              onChange={(event) =>
                setSignInScopes(
                  toggle(signInScopes, value, event.target.checked),
                )
              }
              type="checkbox"
            />
            {label} <code className="text-muted-foreground">{value}</code>
          </label>
        ))}
        <Button
          disabled={isSaving}
          onClick={() => void save({ signInScopes })}
          type="button"
          variant="outline"
        >
          {isSaving && <Spinner />}儲存登入權限
        </Button>
      </div>

      <div className="space-y-3 border-t pt-8">
        <h2 className="text-2xl font-semibold tracking-tight">服務 API 權限</h2>
        {settings.authentication === 'none' ? (
          <p className="text-muted-foreground text-sm">
            Public 客戶端無法取得服務 Token。需要後端服務時，請另建 Confidential
            客戶端。
          </p>
        ) : (
          <>
            <p className="text-muted-foreground text-sm">
              服務 Token 沒有登入使用者。選擇權限後，系統會連結所需 API 資源。
            </p>
            {[...SERVICE_OPTIONS, ...(settings.isAdmin ? IAM_OPTIONS : [])].map(
              ({ value, label }) => (
                <label className="flex items-center gap-2 text-sm" key={value}>
                  <input
                    checked={serviceScopes.includes(value)}
                    disabled={isSaving}
                    onChange={(event) =>
                      setServiceScopes(
                        toggle(serviceScopes, value, event.target.checked),
                      )
                    }
                    type="checkbox"
                  />
                  {label} <code className="text-muted-foreground">{value}</code>
                </label>
              ),
            )}
            <p className="text-muted-foreground text-sm">
              狀態：{settings.serviceScopes.length ? '已啟用' : '尚未啟用'}。
              {settings.resources.length > 0
                && ` 已連結 ${settings.resources.join('、')}`}
            </p>
            <Button
              disabled={isSaving}
              onClick={() => void save({ serviceScopes })}
              type="button"
            >
              {isSaving && <Spinner />}儲存服務權限
            </Button>
          </>
        )}
      </div>

      <div className="space-y-3 border-t pt-8">
        <h2 className="text-xl font-semibold">客戶端狀態</h2>
        <p className="text-muted-foreground text-sm">
          停用後無法取得新 Token。
        </p>
        <Button
          disabled={isSaving}
          onClick={() => void save({ disabled: !settings.disabled })}
          type="button"
          variant="outline"
        >
          {settings.disabled ? '重新啟用' : '停用客戶端'}
        </Button>
      </div>
    </section>
  );
}
