import { useRef, useState } from 'react'
import type { AdminFeatureFlag, FeatureFlagUpdate, FeatureStage, Organization } from '@/api/types'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input, Textarea } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import {
  useCreateFeatureFlag,
  useFeatureFlags,
  useUpdateFeatureFlag,
} from '@/hooks/useFeatureFlags'
import { useOrganizations } from '@/hooks/useOrganizations'

const STAGES = [
  { value: 'off', label: 'Off｜全部關閉' },
  { value: 'alpha', label: 'Alpha｜指定目前組織' },
  { value: 'beta', label: 'Beta｜全域試用' },
  { value: 'ga', label: 'GA｜全域正式開放' },
]
const CONTROL = 'w-full min-h-12 text-base'

function FeatureEditor({
  feature,
  organizations,
  organizationsUnavailable,
  disabled,
}: {
  feature: AdminFeatureFlag
  organizations: Organization[]
  organizationsUnavailable: boolean
  disabled: boolean
}) {
  const mutation = useUpdateFeatureFlag()
  const [draft, setDraft] = useState<FeatureFlagUpdate>({
    name: feature.name,
    description: feature.description,
    stage: feature.stage,
    organizationIds: feature.organizationIds,
  })
  const [saved, setSaved] = useState(false)
  const [validation, setValidation] = useState('')
  const [persistedFeature, setPersistedFeature] = useState(feature)
  // Query structural sharing preserves the reference when the stored values are unchanged.
  // Reconcile during render so no submit can use a draft from an older loaded version.
  if (persistedFeature !== feature) {
    setPersistedFeature(feature)
    setDraft({
      name: feature.name,
      description: feature.description,
      stage: feature.stage,
      organizationIds: feature.organizationIds,
    })
    setSaved(false)
    setValidation('')
  }
  const errorRef = useRef<HTMLParagraphElement>(null)
  const id = `feature-${feature.key}`
  const locked = disabled || mutation.isPending
  const selectedInactive = draft.organizationIds.filter(
    (organizationId) =>
      !organizations.some((org) => org.id === organizationId && org.status === 'active'),
  )
  const missingOrganizations = draft.organizationIds.filter(
    (organizationId) => !organizations.some((org) => org.id === organizationId),
  )
  function change(patch: Partial<FeatureFlagUpdate>) {
    setDraft((previous) => ({ ...previous, ...patch }))
    setSaved(false)
    setValidation('')
    mutation.reset()
  }
  return (
    <form
      aria-labelledby={`${id}-title`}
      className="min-w-0 rounded-xl border border-border bg-card p-5 space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        setSaved(false)
        if (
          draft.stage === 'alpha' &&
          (organizationsUnavailable ||
            draft.organizationIds.length === 0 ||
            selectedInactive.length > 0)
        ) {
          setValidation(
            'Alpha 至少選擇一個啟用中的組織，並移除所有停用或不存在的組織。請先確認組織清單已載入。',
          )
          requestAnimationFrame(() => errorRef.current?.focus())
          return
        }
        mutation.mutate(
          {
            key: feature.key,
            body: { ...draft, name: draft.name.trim(), description: draft.description.trim() },
          },
          { onSuccess: () => setSaved(true) },
        )
      }}
    >
      <div className="space-y-1">
        <h2 id={`${id}-title`} className="font-semibold text-foreground break-words">
          {feature.name}
        </h2>
        <p className="text-sm text-muted-foreground break-all">
          識別碼：{feature.key}（登錄後不可變更）
        </p>
        <p className="text-sm text-muted-foreground">
          目前儲存階段：{STAGES.find((stage) => stage.value === feature.stage)?.label}
        </p>
      </div>
      <fieldset disabled={locked} className="min-w-0 space-y-4">
        <legend className="sr-only">功能設定</legend>
        <div className="space-y-1">
          <label htmlFor={`${id}-name`} className="block text-sm font-medium">
            功能名稱（必填）
          </label>
          <Input
            id={`${id}-name`}
            name="name"
            className={CONTROL}
            required
            maxLength={100}
            value={draft.name}
            onChange={(event) => change({ name: event.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-description`} className="block text-sm font-medium">
            功能說明
          </label>
          <Textarea
            id={`${id}-description`}
            name="description"
            className={`${CONTROL} min-h-24`}
            maxLength={500}
            value={draft.description}
            onChange={(event) => change({ description: event.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-stage`} className="block text-sm font-medium">
            發布階段
          </label>
          <Select
            id={`${id}-stage`}
            value={draft.stage}
            onValueChange={(stage) => change({ stage: stage as FeatureStage })}
            options={STAGES}
            triggerClassName={CONTROL}
            disabled={locked}
          />
        </div>
        <fieldset className="space-y-2 min-w-0" aria-describedby={`${id}-alpha-help`}>
          <legend className="text-sm font-medium">Alpha 組織名單（可複選）</legend>
          <p id={`${id}-alpha-help`} className="text-sm text-muted-foreground">
            Alpha
            僅在使用者目前切換到的組織已列入名單、帳號與成員資格有效時開放；加入其他組織不會跨組織生效。沒有目前組織情境時不開放。Off
            全部關閉；Beta 與 GA 不依名單限制。
          </p>
          {organizationsUnavailable && (
            <p className="text-sm text-destructive">
              組織清單尚未取得，無法儲存 Alpha。請重新載入組織清單。
            </p>
          )}
          {!organizationsUnavailable && organizations.length === 0 && (
            <p className="text-sm text-muted-foreground">
              目前沒有組織，請先建立組織再設定 Alpha。
            </p>
          )}
          <div className="max-h-64 overflow-y-auto rounded-md border border-border p-2 space-y-1">
            {organizations.map((org) => {
              const checked = draft.organizationIds.includes(org.id)
              const inactive = org.status !== 'active'
              const orgId = `${id}-org-${org.id}`
              return (
                <div key={org.id} className="flex min-h-12 items-center gap-3 px-2">
                  <Checkbox
                    id={orgId}
                    name="organizationIds"
                    value={String(org.id)}
                    className="size-5"
                    checked={checked}
                    disabled={locked || (inactive && !checked)}
                    onCheckedChange={(selected) =>
                      change({
                        organizationIds:
                          selected === true
                            ? [...draft.organizationIds, org.id]
                            : draft.organizationIds.filter((item) => item !== org.id),
                      })
                    }
                  />
                  <label htmlFor={orgId} className="min-w-0 flex-1 py-3 text-sm break-words">
                    {org.name}（{inactive ? '已停用，可移除已選項目' : '啟用中'}）
                  </label>
                </div>
              )
            })}
            {missingOrganizations.map((organizationId) => (
              <div key={organizationId} className="flex items-center gap-3 px-2 min-h-12">
                <Checkbox
                  id={`${id}-missing-${organizationId}`}
                  checked
                  disabled={locked}
                  onCheckedChange={() =>
                    change({
                      organizationIds: draft.organizationIds.filter(
                        (item) => item !== organizationId,
                      ),
                    })
                  }
                />
                <label htmlFor={`${id}-missing-${organizationId}`} className="py-3 text-sm">
                  組織 #{organizationId}（無法取得，請移除）
                </label>
              </div>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" className="min-h-12" disabled={locked}>
            {mutation.isPending ? '儲存並確認中…' : '儲存功能設定'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="min-h-12"
            disabled={locked}
            onClick={() =>
              change({
                name: feature.name,
                description: feature.description,
                stage: feature.stage,
                organizationIds: feature.organizationIds,
              })
            }
          >
            還原已儲存設定
          </Button>
        </div>
      </fieldset>
      {validation && (
        <p
          ref={errorRef}
          tabIndex={-1}
          role="alert"
          className="text-sm text-destructive focus:outline-none"
        >
          {validation}
        </p>
      )}
      {mutation.isError && (
        <p role="alert" className="text-sm text-destructive">
          儲存或重新確認失敗。草稿已保留，請重新載入設定確認目前狀態後再重試。
        </p>
      )}
      <p role="status" className="text-sm text-muted-foreground">
        {saved && !mutation.isPending && !mutation.isError && '已儲存並重新取得設定。'}
      </p>
    </form>
  )
}

function RegisterFeature({ disabled }: { disabled: boolean }) {
  const mutation = useCreateFeatureFlag()
  const [key, setKey] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [saved, setSaved] = useState(false)
  const locked = disabled || mutation.isPending
  return (
    <form
      aria-labelledby="register-feature-title"
      className="rounded-xl border border-border bg-card p-5 space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        setSaved(false)
        mutation.mutate(
          { key, name: name.trim(), description: description.trim() },
          {
            onSuccess: () => {
              setKey('')
              setName('')
              setDescription('')
              setSaved(true)
            },
          },
        )
      }}
      onChange={() => {
        setSaved(false)
        mutation.reset()
      }}
    >
      <h2 id="register-feature-title" className="font-semibold">
        登錄新功能
      </h2>
      <p className="text-sm text-muted-foreground">
        新功能預設 Off。登錄只新增發布設定；產品程式需接入相同識別碼，才會控制實際功能。
      </p>
      <fieldset disabled={locked} className="space-y-4 min-w-0">
        <legend className="sr-only">新功能資料</legend>
        <div className="space-y-1">
          <label htmlFor="new-feature-key" className="block text-sm font-medium">
            穩定識別碼（必填）
          </label>
          <Input
            id="new-feature-key"
            name="key"
            className={CONTROL}
            required
            maxLength={64}
            pattern="[A-Za-z][A-Za-z0-9_\x2d]*"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby="new-feature-key-help"
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
          <p id="new-feature-key-help" className="text-sm text-muted-foreground">
            英文字母開頭，僅英文字母、數字、底線與連字號，最多 64 字元；建立後不可更改。
          </p>
        </div>
        <div className="space-y-1">
          <label htmlFor="new-feature-name" className="block text-sm font-medium">
            新功能名稱（必填）
          </label>
          <Input
            id="new-feature-name"
            name="name"
            className={CONTROL}
            required
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="new-feature-description" className="block text-sm font-medium">
            新功能說明
          </label>
          <Textarea
            id="new-feature-description"
            name="description"
            className={`${CONTROL} min-h-24`}
            maxLength={500}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <Button type="submit" className="min-h-12" disabled={locked}>
          {mutation.isPending ? '登錄並確認中…' : '登錄功能'}
        </Button>
      </fieldset>
      {mutation.isError && (
        <p role="alert" className="text-sm text-destructive">
          登錄或重新確認失敗。請重新載入設定確認識別碼是否已存在，再重試；新增成功後也會先維持 Off。
        </p>
      )}
      <p role="status" className="text-sm text-muted-foreground">
        {saved &&
          !mutation.isPending &&
          !mutation.isError &&
          '已登錄並重新取得設定，新功能為 Off。'}
      </p>
    </form>
  )
}

export function FeatureFlagsPage() {
  const query = useFeatureFlags()
  const organizations = useOrganizations()
  const unavailable = query.isPending || query.isError || query.isFetching
  return (
    <div className="space-y-6 min-w-0">
      <PageHeader
        title="功能管理"
        description="登錄功能、編輯說明，並管理 Off／Alpha／Beta／GA 發布階段。"
      />
      <div className="rounded-lg border border-border bg-muted p-4 text-sm text-muted-foreground space-y-2">
        <p>
          僅修改目前管理後台所連接的後端環境，不會同步其他環境。儲存時一次更新該功能的名稱、說明、發布階段及整份
          Alpha 組織名單。
        </p>
        <p>
          Off：全部關閉。Alpha：僅指定的目前組織。Beta：全域試用。GA：全域正式開放。首頁學習足跡時間軸與未來信件入口沒有目前組織情境，因此
          Alpha 不開放；Beta／GA 才全域顯示。既有信件寄送與開信閱讀不受入口設定影響。
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="secondary"
          className="min-h-12"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          {query.isFetching ? '設定載入中…' : '重新載入設定'}
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="min-h-12"
          disabled={organizations.isFetching}
          onClick={() => void organizations.refetch()}
        >
          {organizations.isFetching ? '組織載入中…' : '重新載入組織清單'}
        </Button>
      </div>
      {query.isPending && <p role="status">正在讀取功能設定…</p>}
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          無法讀取功能設定，請重新載入設定後再試。
        </p>
      )}
      {organizations.isError && (
        <p role="alert" className="text-sm text-destructive">
          無法讀取組織清單，請重試；Alpha 暫時無法儲存。
        </p>
      )}
      {!query.isPending && !query.isError && query.data?.length === 0 && (
        <p>尚未登錄功能，可在下方新增。</p>
      )}
      <div className="space-y-5">
        {query.data?.map((feature) => (
          <FeatureEditor
            key={feature.key}
            feature={feature}
            organizations={organizations.data ?? []}
            organizationsUnavailable={
              organizations.isPending || organizations.isError || organizations.isFetching
            }
            disabled={unavailable}
          />
        ))}
      </div>
      <RegisterFeature disabled={unavailable} />
    </div>
  )
}
