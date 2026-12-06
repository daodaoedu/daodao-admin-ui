import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { FeatureFlagsPage } from '../FeatureFlagsPage'

const api = vi.hoisted(() => ({
  listFeatureFlags: vi.fn(),
  createFeatureFlag: vi.fn(),
  updateFeatureFlag: vi.fn(),
  listOrganizations: vi.fn(),
}))
vi.mock('@/api/admin-feature-flags', () => api)
vi.mock('@/api/admin-organization', () => ({ listOrganizations: api.listOrganizations }))
const rows = [
  {
    key: 'homeTimeline',
    name: '首頁學習足跡時間軸',
    description: '首頁時間軸',
    stage: 'off',
    organizationIds: [],
    updatedAt: '2026-11-26T00:00:00Z',
    revision: 1,
    owner: null,
    reviewDate: null,
  },
  {
    key: 'futureLetterEntry',
    name: '未來信件入口',
    description: '保留寄送與閱讀',
    stage: 'off',
    organizationIds: [],
    updatedAt: '2026-11-26T00:00:00Z',
    revision: 1,
    owner: null,
    reviewDate: null,
  },
]
const organizations = [
  { id: 1, name: '組織 A', status: 'active' },
  { id: 2, name: '組織 B', status: 'active' },
  { id: 3, name: '停用組織', status: 'suspended' },
]
function response(data: unknown) {
  return { data: { success: true, data } }
}
function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <FeatureFlagsPage />
    </QueryClientProvider>,
  )
  return client
}
async function ready() {
  await waitFor(() =>
    expect(screen.getByRole('form', { name: '首頁學習足跡時間軸' })).toBeInTheDocument(),
  )
  const form = screen.getByRole('form', { name: '首頁學習足跡時間軸' })
  await waitFor(() =>
    expect(within(form).getByRole('button', { name: '儲存功能設定' })).toBeEnabled(),
  )
  return within(form)
}
async function stage(form: ReturnType<typeof within>, label: string) {
  fireEvent.keyDown(form.getByRole('combobox', { name: '發布階段' }), { key: 'Enter' })
  fireEvent.click(await screen.findByRole('option', { name: label }))
}
beforeEach(() => {
  vi.resetAllMocks()
  Element.prototype.scrollIntoView = vi.fn()
  // jsdom lacks layout observation used by Radix form participation.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  api.listFeatureFlags.mockResolvedValue(response(rows))
  api.listOrganizations.mockResolvedValue(response(organizations))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('disables registration while loading and allows retry after a read failure', async () => {
  api.listFeatureFlags.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(response(rows))
  setup()
  expect(screen.getByRole('button', { name: '登錄功能' })).toBeDisabled()
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: '重新載入設定' }))
  await ready()
})

it('registers and renders a third feature from the backend rather than a fixed key list', async () => {
  const third = {
    key: 'third-feature',
    name: '第三個功能',
    description: '新的功能',
    stage: 'off',
    organizationIds: [],
    updatedAt: 'now',
  }
  api.createFeatureFlag.mockResolvedValue(response(third))
  setup()
  await ready()
  api.listFeatureFlags.mockResolvedValue(response([...rows, third]))
  fireEvent.change(screen.getByLabelText('穩定識別碼（必填）'), { target: { value: third.key } })
  fireEvent.change(screen.getByLabelText('新功能名稱（必填）'), { target: { value: third.name } })
  fireEvent.change(screen.getByLabelText('新功能說明'), { target: { value: third.description } })
  fireEvent.click(screen.getByRole('button', { name: '登錄功能' }))
  await screen.findByText('已登錄並重新取得設定，新功能為 Off。')
  expect(api.createFeatureFlag).toHaveBeenCalledWith({
    owner: null,
    reviewDate: null,
    key: third.key,
    name: third.name,
    description: third.description,
  })
  expect(screen.getByRole('form', { name: third.name })).toBeInTheDocument()
  expect(api.listFeatureFlags).toHaveBeenCalledTimes(2)
})

it('submits metadata, stage and the complete Alpha roster atomically only on save', async () => {
  api.updateFeatureFlag.mockResolvedValue(
    response({ ...rows[0], stage: 'alpha', organizationIds: [1, 2] }),
  )
  setup()
  const form = await ready()
  await stage(form, 'Alpha｜指定目前組織')
  fireEvent.click(form.getByRole('checkbox', { name: '組織 A（啟用中）' }))
  fireEvent.click(form.getByRole('checkbox', { name: '組織 B（啟用中）' }))
  fireEvent.change(form.getByLabelText('功能名稱（必填）'), { target: { value: '新的名稱' } })
  fireEvent.change(form.getByLabelText('功能說明'), { target: { value: '新的說明' } })
  expect(api.updateFeatureFlag).not.toHaveBeenCalled()
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  await screen.findByText('已儲存並重新取得設定。')
  expect(api.updateFeatureFlag).toHaveBeenCalledWith('homeTimeline', {
    expectedRevision: 1,
    owner: null,
    reviewDate: null,
    name: '新的名稱',
    description: '新的說明',
    stage: 'alpha',
    organizationIds: [1, 2],
  })
  expect(api.listFeatureFlags).toHaveBeenCalledTimes(2)
})

it('blocks Alpha without an active organization and prevents selecting inactive ones', async () => {
  setup()
  const form = await ready()
  await stage(form, 'Alpha｜指定目前組織')
  expect(form.getByRole('checkbox', { name: '停用組織（已停用，可移除已選項目）' })).toBeDisabled()
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  await form.findByRole('alert')
  expect(api.updateFeatureFlag).not.toHaveBeenCalled()
})

it('allows removing a previously saved suspended organization before Alpha save', async () => {
  api.listFeatureFlags.mockResolvedValue(
    response([{ ...rows[0], stage: 'alpha', organizationIds: [1, 3] }, rows[1]]),
  )
  api.updateFeatureFlag.mockResolvedValue(
    response({ ...rows[0], stage: 'alpha', organizationIds: [1] }),
  )
  setup()
  const form = await ready()
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  await form.findByRole('alert')
  fireEvent.click(form.getByRole('checkbox', { name: '停用組織（已停用，可移除已選項目）' }))
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  await screen.findByText('已儲存並重新取得設定。')
  expect(api.updateFeatureFlag).toHaveBeenCalledWith(
    'homeTimeline',
    expect.objectContaining({ stage: 'alpha', organizationIds: [1] }),
  )
})

it('saves Beta globally while retaining the Alpha roster', async () => {
  api.listFeatureFlags.mockResolvedValue(
    response([{ ...rows[0], stage: 'alpha', organizationIds: [1] }, rows[1]]),
  )
  api.updateFeatureFlag.mockResolvedValue(
    response({ ...rows[0], stage: 'beta', organizationIds: [1] }),
  )
  setup()
  const form = await ready()
  await stage(form, 'Beta｜全域試用')
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  fireEvent.click(await screen.findByRole('button', { name: '確認全域開放並儲存' }))
  await screen.findByText('已儲存並重新取得設定。')
  expect(api.updateFeatureFlag).toHaveBeenCalledWith(
    'homeTimeline',
    expect.objectContaining({ stage: 'beta', organizationIds: [1] }),
  )
})

it('locks a pending submission and waits for persistence and confirmation before claiming success', async () => {
  let finish: (value: unknown) => void = () => {}
  api.updateFeatureFlag.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  setup()
  const form = await ready()
  await stage(form, 'GA｜全域正式開放')
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  fireEvent.click(await screen.findByRole('button', { name: '確認全域開放並儲存' }))
  await waitFor(() => expect(api.updateFeatureFlag).toHaveBeenCalledTimes(1))
  expect(form.getByRole('combobox')).toBeDisabled()
  expect(screen.queryByText('已儲存並重新取得設定。')).not.toBeInTheDocument()
  finish(response({ ...rows[0], stage: 'ga' }))
  await screen.findByText('已儲存並重新取得設定。')
})

it('retains draft changes and reports a failed write without claiming success', async () => {
  api.updateFeatureFlag.mockRejectedValue(new Error('offline'))
  setup()
  const form = await ready()
  fireEvent.change(form.getByLabelText('功能說明'), { target: { value: '尚未儲存的說明' } })
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  await form.findByRole('alert')
  expect(form.getByLabelText('功能說明')).toHaveValue('尚未儲存的說明')
  expect(screen.queryByText('已儲存並重新取得設定。')).not.toBeInTheDocument()
})

it('does not report success when writing succeeds but confirmation fails', async () => {
  api.updateFeatureFlag.mockResolvedValue(response(rows[0]))
  setup()
  const form = await ready()
  api.listFeatureFlags.mockRejectedValue(new Error('offline'))
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2))
  expect(screen.queryByText('已儲存並重新取得設定。')).not.toBeInTheDocument()
  expect(form.getByRole('button', { name: '儲存功能設定' })).toBeDisabled()
})

it('blocks Alpha when organization lookup fails and supports organization retry', async () => {
  api.listOrganizations
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(response(organizations))
  setup()
  const form = await ready()
  await stage(form, 'Alpha｜指定目前組織')
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  expect(api.updateFeatureFlag).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '重新載入組織清單' }))
  await form.findByRole('checkbox', { name: '組織 A（啟用中）' })
})

it('handles an empty registry without fabricating built-in features', async () => {
  api.listFeatureFlags.mockResolvedValue(response([]))
  setup()
  await screen.findByText('尚未登錄功能，可在下方新增。')
  expect(screen.queryByRole('form', { name: '首頁學習足跡時間軸' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: '登錄功能' })).toBeEnabled()
})

it('retains a rejected registration and does not claim the feature was created', async () => {
  api.createFeatureFlag.mockRejectedValue(new Error('duplicate key'))
  setup()
  await ready()
  fireEvent.change(screen.getByLabelText('穩定識別碼（必填）'), {
    target: { value: 'duplicateKey' },
  })
  fireEvent.change(screen.getByLabelText('新功能名稱（必填）'), { target: { value: '重複功能' } })
  fireEvent.click(screen.getByRole('button', { name: '登錄功能' }))
  await screen.findByRole('alert')
  expect(screen.getByLabelText('穩定識別碼（必填）')).toHaveValue('duplicateKey')
  expect(screen.queryByText('已登錄並重新取得設定，新功能為 Off。')).not.toBeInTheDocument()
})

it('requires successful confirmation after registration before claiming it was created', async () => {
  api.createFeatureFlag.mockResolvedValue(
    response({ key: 'newFlag', name: '新功能', stage: 'off', organizationIds: [] }),
  )
  setup()
  await ready()
  api.listFeatureFlags.mockRejectedValue(new Error('confirmation failed'))
  fireEvent.change(screen.getByLabelText('穩定識別碼（必填）'), { target: { value: 'newFlag' } })
  fireEvent.change(screen.getByLabelText('新功能名稱（必填）'), { target: { value: '新功能' } })
  fireEvent.click(screen.getByRole('button', { name: '登錄功能' }))
  await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2))
  expect(screen.queryByText('已登錄並重新取得設定，新功能為 Off。')).not.toBeInTheDocument()
  expect(screen.getByLabelText('穩定識別碼（必填）')).toHaveValue('newFlag')
})

it('reloads updated persisted fields before saving instead of overwriting another administrator', async () => {
  setup()
  const form = await ready()
  fireEvent.change(form.getByLabelText('功能說明'), { target: { value: '舊草稿' } })
  const latest = {
    ...rows[0],
    description: '其他管理員的新說明',
    stage: 'alpha',
    organizationIds: [2],
    updatedAt: '2026-11-28T00:00:00Z',
    revision: 2,
  }
  api.listFeatureFlags.mockResolvedValue(response([latest, rows[1]]))
  api.updateFeatureFlag.mockResolvedValue(response(latest))
  fireEvent.click(screen.getByRole('button', { name: '重新載入設定' }))
  await waitFor(() => expect(form.getByLabelText('功能說明')).toHaveValue('其他管理員的新說明'))
  expect(form.getByRole('combobox', { name: '發布階段' })).toHaveTextContent('Alpha｜指定目前組織')
  expect(form.getByRole('checkbox', { name: '組織 B（啟用中）' })).toBeChecked()
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  await waitFor(() =>
    expect(api.updateFeatureFlag).toHaveBeenCalledWith('homeTimeline', {
      expectedRevision: 2,
      owner: null,
      reviewDate: null,
      name: rows[0].name,
      description: latest.description,
      stage: 'alpha',
      organizationIds: [2],
    }),
  )
})

it('keeps a failed-save draft when reloading finds no persisted changes', async () => {
  api.updateFeatureFlag.mockRejectedValue(new Error('offline'))
  setup()
  const form = await ready()
  fireEvent.change(form.getByLabelText('功能說明'), { target: { value: '待重試的說明' } })
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  await form.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: '重新載入設定' }))
  await waitFor(() => expect(api.listFeatureFlags).toHaveBeenCalledTimes(2))
  await waitFor(() => expect(form.getByRole('button', { name: '儲存功能設定' })).toBeEnabled())
  expect(form.getByLabelText('功能說明')).toHaveValue('待重試的說明')
})

it('requires global opening confirmation and cancellation preserves the editable draft', async () => {
  setup()
  const form = await ready()
  await stage(form, 'Beta｜全域試用')
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  const dialog = await screen.findByRole('dialog', { name: '確認全域開放' })
  expect(api.updateFeatureFlag).not.toHaveBeenCalled()
  fireEvent.click(within(dialog).getByRole('button', { name: '取消' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(form.getByRole('combobox')).toHaveTextContent('Beta｜全域試用')
  expect(api.updateFeatureFlag).not.toHaveBeenCalled()
})

it('preserves stale drafts on 409 and explicitly reloads the latest revision', async () => {
  api.updateFeatureFlag.mockRejectedValue({ response: { status: 409 } })
  setup()
  const form = await ready()
  fireEvent.change(form.getByLabelText('功能說明'), { target: { value: '衝突草稿' } })
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  await form.findByText(/其他管理員已更新/)
  expect(form.getByLabelText('功能說明')).toHaveValue('衝突草稿')
  api.listFeatureFlags.mockResolvedValue(
    response([{ ...rows[0], revision: 2, description: '最新內容' }, rows[1]]),
  )
  fireEvent.click(form.getByRole('button', { name: '放棄草稿並載入最新設定' }))
  await waitFor(() => expect(form.getByLabelText('功能說明')).toHaveValue('最新內容'))
  expect(form.getByText(/版本：2/)).toBeInTheDocument()
})

it('closes global confirmation on background changes and preserves the reviewed draft revision', async () => {
  const client = setup()
  const form = await ready()
  await stage(form, 'Beta｜全域試用')
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  await screen.findByRole('dialog', { name: '確認全域開放' })
  client.setQueryData(
    ['admin', 'feature-flags'],
    [{ ...rows[0], revision: 2, stage: 'alpha', organizationIds: [2] }, rows[1]],
  )
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(form.getByRole('combobox')).toHaveTextContent('Beta｜全域試用')
  expect(form.getByRole('alert')).toHaveTextContent('草稿與原版本已保留')
  expect(api.updateFeatureFlag).not.toHaveBeenCalled()
  api.updateFeatureFlag.mockRejectedValue({ response: { status: 409 } })
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  fireEvent.click(await screen.findByRole('button', { name: '確認全域開放並儲存' }))
  await form.findByText(/其他管理員已更新/)
  expect(api.updateFeatureFlag).toHaveBeenCalledWith(
    'homeTimeline',
    expect.objectContaining({ expectedRevision: 1, stage: 'beta' }),
  )
  expect(form.getByRole('combobox')).toHaveTextContent('Beta｜全域試用')
})

it('reports confirmed success after the persisted revision actually increments', async () => {
  const latest = { ...rows[0], revision: 2, description: '已確認的修改' }
  api.updateFeatureFlag.mockImplementation(async () => {
    api.listFeatureFlags.mockResolvedValue(response([latest, rows[1]]))
    return response(latest)
  })
  setup()
  const form = await ready()
  fireEvent.change(form.getByLabelText('功能說明'), { target: { value: latest.description } })
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  await form.findByText('已儲存並重新取得設定。')
  expect(form.getByText(/版本：2/)).toBeInTheDocument()
  expect(form.getByLabelText('功能說明')).toHaveValue(latest.description)
})

it('uses the successful response revision and normalized owner and roster on a second save', async () => {
  const latest = { ...rows[0], revision: 2, stage: 'alpha', organizationIds: [1, 2], owner: '團隊' }
  api.updateFeatureFlag.mockImplementation(async () => {
    api.listFeatureFlags.mockResolvedValue(response([latest, rows[1]]))
    return response(latest)
  })
  setup()
  const form = await ready()
  await stage(form, 'Alpha｜指定目前組織')
  fireEvent.change(form.getByLabelText('負責人（選填）'), { target: { value: '  團隊  ' } })
  fireEvent.click(form.getByRole('checkbox', { name: '組織 B（啟用中）' }))
  fireEvent.click(form.getByRole('checkbox', { name: '組織 A（啟用中）' }))
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  await form.findByText('已儲存並重新取得設定。')
  expect(form.getByLabelText('負責人（選填）')).toHaveValue('團隊')
  fireEvent.click(form.getByRole('button', { name: '儲存功能設定' }))
  await waitFor(() =>
    expect(api.updateFeatureFlag).toHaveBeenLastCalledWith(
      'homeTimeline',
      expect.objectContaining({ expectedRevision: 2, owner: '團隊', organizationIds: [1, 2] }),
    ),
  )
})
