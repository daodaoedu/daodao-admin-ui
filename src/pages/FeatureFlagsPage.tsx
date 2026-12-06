import { useQueryClient } from '@tanstack/react-query'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useRef, useState } from 'react'
import type { AdminFeatureFlag, FeatureFlagUpdate, FeatureStage, Organization } from '@/api/types'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog } from '@/components/ui/dialog'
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
  reloadVersion,
}: {
  feature: AdminFeatureFlag
  organizations: Organization[]
  organizationsUnavailable: boolean
  disabled: boolean
  reloadVersion: number
}) {
  const mutation = useUpdateFeatureFlag()
  const client = useQueryClient()
  const [confirmGlobal, setConfirmGlobal] = useState(false)
  const conflict =
    mutation.isError &&
    (mutation.error as { response?: { status?: number } })?.response?.status === 409
  const validationFailure =
    mutation.isError &&
    [400, 422].includes(
      (mutation.error as { response?: { status?: number } })?.response?.status ?? 0,
    )
  const [draft, setDraft] = useState<FeatureFlagUpdate>({
    expectedRevision: feature.revision,
    owner: feature.owner,
    reviewDate: feature.reviewDate,
    name: feature.name,
    description: feature.description,
    stage: feature.stage,
    organizationIds: feature.organizationIds,
  })
  const [validation, setValidation] = useState('')
  const [persistedFeature, setPersistedFeature] = useState(feature)
  const [loadedVersion, setLoadedVersion] = useState(reloadVersion)
  // Preserve the revision a draft was based on when background refetch discovers another write.
  // Only the explicit reload path or our own successful save can replace that draft.
  if (persistedFeature !== feature || loadedVersion !== reloadVersion) {
    const explicitReload = loadedVersion !== reloadVersion
    const changedRevision = draft.expectedRevision !== feature.revision
    const dirty =
      draft.name !== persistedFeature.name ||
      draft.description !== persistedFeature.description ||
      draft.stage !== persistedFeature.stage ||
      draft.owner !== persistedFeature.owner ||
      draft.reviewDate !== persistedFeature.reviewDate ||
      JSON.stringify(draft.organizationIds) !== JSON.stringify(persistedFeature.organizationIds)
    setPersistedFeature(feature)
    setLoadedVersion(reloadVersion)
    if (!conflict && (!dirty || (explicitReload && changedRevision))) {
      setDraft({
        expectedRevision: feature.revision,
        owner: feature.owner,
        reviewDate: feature.reviewDate,
        name: feature.name,
        description: feature.description,
        stage: feature.stage,
        organizationIds: feature.organizationIds,
      })
      setValidation('')
    } else if (changedRevision) {
      setValidation('設定已有新版本，草稿與原版本已保留。請載入最新設定後重新確認。')
    }
    setConfirmGlobal(false)
  }
  const errorRef = useRef<HTMLParagraphElement>(null)
  const saveButtonRef = useRef<HTMLButtonElement>(null)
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
    setValidation('')
    mutation.reset()
  }
  function save() {
    mutation.mutate(
      {
        key: feature.key,
        body: { ...draft, name: draft.name.trim(), description: draft.description.trim() },
      },
      {
        onSuccess: (updated) => {
          // Use the actual server response to advance the draft's base revision and normalization.
          setDraft({
            expectedRevision: updated.revision,
            name: updated.name,
            description: updated.description,
            stage: updated.stage,
            organizationIds: updated.organizationIds,
            owner: updated.owner,
            reviewDate: updated.reviewDate,
          })
          setValidation('')
        },
      },
    )
  }
  return (
    <form
      aria-labelledby={`${id}-title`}
      className="min-w-0 rounded-xl border border-border bg-card p-5 space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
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
        if (
          (feature.stage === 'off' || feature.stage === 'alpha') &&
          (draft.stage === 'beta' || draft.stage === 'ga')
        ) {
          setConfirmGlobal(true)
          return
        }
        save()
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
          版本：{feature.revision}｜目前儲存階段：
          {STAGES.find((stage) => stage.value === feature.stage)?.label}
        </p>
      </div>
      <Dialog open={confirmGlobal} onOpenChange={setConfirmGlobal}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" />
          <DialogPrimitive.Content
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              saveButtonRef.current?.focus()
            }}
            className="fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-card p-5 shadow-sm w-[90vw] max-w-lg max-h-[90dvh] overflow-y-auto space-y-4"
          >
            <DialogPrimitive.Title className="text-lg font-semibold">
              確認全域開放
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="text-sm text-muted-foreground">
              {feature.name}（{feature.key}）將由 {feature.stage === 'off' ? 'Off' : 'Alpha'} 變為{' '}
              {draft.stage === 'beta' ? 'Beta' : 'GA'}，對所有符合產品資格的使用者開放，不再受 Alpha
              組織名單限制。沒有目前組織情境的入口也會顯示。
            </DialogPrimitive.Description>
            <div className="flex flex-wrap justify-end gap-3">
              <DialogPrimitive.Close asChild>
                <Button type="button" variant="secondary" className="min-h-12">
                  取消
                </Button>
              </DialogPrimitive.Close>
              <Button
                type="button"
                className="min-h-12"
                onClick={() => {
                  setConfirmGlobal(false)
                  save()
                }}
              >
                確認全域開放並儲存
              </Button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </Dialog>
      <fieldset disabled={locked || conflict} className="min-w-0 space-y-4">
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
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor={`${id}-owner`} className="block text-sm font-medium">
              負責人（選填）
            </label>
            <Input
              id={`${id}-owner`}
              className={CONTROL}
              maxLength={100}
              value={draft.owner ?? ''}
              onChange={(event) => change({ owner: event.target.value || null })}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor={`${id}-review-date`} className="block text-sm font-medium">
              檢視日期（選填）
            </label>
            <Input
              id={`${id}-review-date`}
              type="date"
              className={`${CONTROL} [color-scheme:light] dark:[color-scheme:dark]`}
              value={draft.reviewDate ?? ''}
              onChange={(event) => change({ reviewDate: event.target.value || null })}
            />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          負責人與日期僅供管理追蹤；到期不會自動關閉功能。
        </p>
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
          <Button ref={saveButtonRef} type="submit" className="min-h-12" disabled={locked}>
            {mutation.isPending ? '儲存並確認中…' : '儲存功能設定'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="min-h-12"
            disabled={locked}
            onClick={() =>
              change({
                expectedRevision: feature.revision,
                owner: feature.owner,
                reviewDate: feature.reviewDate,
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
        <div className="space-y-3">
          <p role="alert" className="text-sm text-destructive">
            {conflict
              ? '其他管理員已更新此功能，未覆寫任何設定。草稿已保留；請先載入最新設定再編輯。'
              : '儲存或重新確認失敗。草稿已保留，請重新載入設定確認目前狀態後再重試。'}
          </p>
          {validationFailure && (
            <p className="text-sm text-destructive">
              欄位驗證未通過：請確認名稱、Alpha
              組織、負責人長度與檢視日期；若後端已更新，請重新載入設定。
            </p>
          )}
          {conflict && (
            <Button
              type="button"
              variant="secondary"
              className="min-h-12"
              disabled={disabled}
              onClick={async () => {
                await client
                  .invalidateQueries(
                    { queryKey: ['admin', 'feature-flags'] },
                    { throwOnError: true },
                  )
                  .then(() => {
                    const latest = client
                      .getQueryData<AdminFeatureFlag[]>(['admin', 'feature-flags'])
                      ?.find((item) => item.key === feature.key)
                    if (latest)
                      setDraft({
                        name: latest.name,
                        description: latest.description,
                        stage: latest.stage,
                        organizationIds: latest.organizationIds,
                        owner: latest.owner,
                        reviewDate: latest.reviewDate,
                        expectedRevision: latest.revision,
                      })
                    setValidation('')
                    mutation.reset()
                  })
                  .catch(() => {})
              }}
            >
              放棄草稿並載入最新設定
            </Button>
          )}
        </div>
      )}
      <p role="status" className="text-sm text-muted-foreground">
        {mutation.isSuccess &&
          !disabled &&
          feature.revision === mutation.data?.revision &&
          '已儲存並重新取得設定。'}
      </p>
    </form>
  )
}

function RegisterFeature({ disabled }: { disabled: boolean }) {
  const mutation = useCreateFeatureFlag()
  const [owner, setOwner] = useState('')
  const [reviewDate, setReviewDate] = useState('')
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
          {
            key,
            name: name.trim(),
            description: description.trim(),
            owner: owner.trim() || null,
            reviewDate: reviewDate || null,
          },
          {
            onSuccess: () => {
              setOwner('')
              setReviewDate('')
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
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="new-feature-owner" className="block text-sm font-medium">
              新功能負責人（選填）
            </label>
            <Input
              id="new-feature-owner"
              className={CONTROL}
              maxLength={100}
              value={owner}
              onChange={(event) => setOwner(event.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="new-feature-review-date" className="block text-sm font-medium">
              新功能檢視日期（選填）
            </label>
            <Input
              id="new-feature-review-date"
              type="date"
              className={`${CONTROL} [color-scheme:light] dark:[color-scheme:dark]`}
              value={reviewDate}
              onChange={(event) => setReviewDate(event.target.value)}
            />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">檢視日期僅供提醒，不會自動變更發布階段。</p>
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
  const [reloadVersion, setReloadVersion] = useState(0)
  const organizations = useOrganizations()
  const unavailable = query.isPending || query.isError || query.isFetching
  return (
    <div className="space-y-6 min-w-0">
      <PageHeader
        title="功能管理"
        description="登錄功能、編輯說明，並管理 Off／Alpha／Beta／GA 發布階段。"
      />
      <div className="rounded-lg border-2 border-primary/40 bg-muted p-4 text-sm text-foreground space-y-3">
        <p className="font-semibold break-all">
          目前後台：{window.location.origin}（設定僅套用此後台連接的後端）
        </p>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Off：關閉已接入的入口。</strong>既有信件排程寄送、開信閱讀與其他業務不會停止。
          </li>
          <li>
            <strong>Alpha：僅指定的有效目前組織。</strong>
            首頁時間軸與未來信件入口沒有目前組織情境，Alpha 不顯示。
          </li>
          <li>
            <strong>Beta：全域試用；GA：全域正式開放。</strong>兩者均對所有使用者開放，不受 Alpha
            名單限制，仍須符合產品原有資格。
          </li>
          <li>
            正常連線且頁面在前景時，約每 30
            秒重新查詢設定；切回頁面或恢復連線也會更新。背景或離線時不保證即時套用。
          </li>
        </ul>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="secondary"
          className="min-h-12"
          disabled={query.isFetching}
          onClick={() =>
            void query.refetch().then((result) => {
              if (result.isSuccess) setReloadVersion((version) => version + 1)
            })
          }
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
            reloadVersion={reloadVersion}
          />
        ))}
      </div>
      <RegisterFeature disabled={unavailable} />
    </div>
  )
}
