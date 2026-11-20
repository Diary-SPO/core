import type {
  AcademicRecord,
  AttestationResponse,
  Day,
  NotificationsResponse,
  PerformanceCurrent,
  PersonResponse,
  ResponseLogin,
  UserData
} from '@diary-spo/shared'

import type { DiaryHttpResponse, DiaryHttpTransport } from './transport.ts'

const JSON_HEADERS = {
  'Content-Type': 'application/json;charset=UTF-8'
}

export class DiaryClientError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
    this.name = 'DiaryClientError'
  }
}

// Ответ 200, но обработать его упали мы: дневник поменял форму данных.
export const isLoginShapeError = (error: unknown): boolean =>
  error instanceof DiaryClientError &&
  error.status === 502 &&
  error.message.startsWith('Login response')

export interface LoginInput {
  login: string
  /**SHA-256/base64 */
  password: string
}

export interface DiaryLoginResult {
  user: ResponseLogin
  responseHeaders: Record<string, string>[]
}

export interface EsiaSettings {
  bindEsiaUrl: string | null
  fromEsia: boolean
  isAvailable: boolean
  esiaOnly: boolean
  loginUrl: string | null
  logoutUrl: string | null
  redirectUri: string | null
  useSaml: boolean
}

export interface DiaryOrganization {
  name: string
  shortName: string | null
  abbreviation: string | null
  phone: string | null
  fax: string | null
  email: string | null
  site: string | null
  directorName: string | null
  directorPosition: string | null
  legalAddress: string | null
  actualAddress: string | null
  mailAddress: string | null
  region: string | null
  settlement: string | null
  inn: string | null
  kpp: string | null
  ogrn: string | null
  founders: string | null
}

const asOrgText = (value: unknown): string | null => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export const mapDiaryOrganization = (
  raw: Record<string, unknown>
): DiaryOrganization => {
  const address =
    raw.address && typeof raw.address === 'object'
      ? (raw.address as Record<string, unknown>)
      : null
  const banking =
    raw.bankingDetails && typeof raw.bankingDetails === 'object'
      ? (raw.bankingDetails as Record<string, unknown>)
      : null

  return {
    name:
      asOrgText(raw.name) ?? asOrgText(raw.shortName) ?? 'Учебное заведение',
    shortName: asOrgText(raw.shortName),
    abbreviation: asOrgText(raw.abbreviation),
    phone: asOrgText(raw.phone),
    fax: asOrgText(raw.fax),
    email: asOrgText(raw.email),
    site: asOrgText(raw.site),
    directorName: asOrgText(raw.directorName),
    directorPosition: asOrgText(raw.directorPosition),
    legalAddress: asOrgText(raw.legalAddress),
    actualAddress: asOrgText(raw.actualAddress),
    mailAddress: asOrgText(address?.mailAddress),
    region: asOrgText(address?.region),
    settlement: asOrgText(address?.settlement),
    inn: asOrgText(banking?.inn),
    kpp: asOrgText(banking?.kpp),
    ogrn: asOrgText(banking?.ogrn),
    founders: asOrgText(banking?.founders)
  }
}

export interface EsiaLoginStart {
  loginUrl: string
  responseHeaders: Record<string, string>[]
}

export class DiaryClient {
  private studentId: number | null = null

  constructor(
    private readonly baseUrl: string,
    private readonly transport: DiaryHttpTransport
  ) {}

  async login({ login, password }: LoginInput): Promise<DiaryLoginResult> {
    const responseHeaders: Record<string, string>[] = []
    const collectHeaders = (response: DiaryHttpResponse<unknown>) => {
      responseHeaders.push(response.headers)
    }

    const auth = await this.request<UserData>(
      '/services/security/login',
      {
        method: 'POST',
        body: { login, password, isRemember: true }
      },
      collectHeaders
    )

    const account = await this.request<PersonResponse>(
      '/services/security/account-settings',
      {},
      collectHeaders
    )

    return this.createLoginResult(auth, account, responseHeaders, login)
  }

  async prepareEsiaLogin(): Promise<EsiaLoginStart> {
    const settingsResponse = await this.requestWithResponse<EsiaSettings>(
      '/services/security/esia-settings'
    )
    const { data: settings } = settingsResponse

    if (!settings.isAvailable || !settings.loginUrl) {
      throw new DiaryClientError('ESIA login is not available', 404)
    }

    // redirect_uri покрыт sign, подмена ломает авторизацию.
    return {
      loginUrl: settings.loginUrl,
      responseHeaders: [settingsResponse.headers]
    }
  }

  async finishEsiaLogin(): Promise<DiaryLoginResult> {
    // Код уже обменян в WebView, забираем tenants и профиль.
    const responseHeaders: Record<string, string>[] = []
    const collectHeaders = (response: DiaryHttpResponse<unknown>) => {
      responseHeaders.push(response.headers)
    }

    const auth = await this.request<UserData>(
      '/services/security/get-esia-tenants',
      {},
      collectHeaders
    )
    const account = await this.request<PersonResponse>(
      '/services/security/account-settings',
      {},
      collectHeaders
    )

    return this.createLoginResult(auth, account, responseHeaders)
  }

  async logout(): Promise<{ success: true }> {
    this.studentId = null
    await this.transport.clearSession?.()
    return { success: true }
  }

  getLessons(startDate: string, endDate: string): Promise<Day[]> {
    return this.request(
      `/services/students/${this.requireStudentId()}/lessons/${startDate}/${endDate}`
    )
  }

  getPerformance(): Promise<PerformanceCurrent> {
    return this.request(
      `/services/reports/current/performance/${this.requireStudentId()}`
    )
  }

  getAttestation(): Promise<AttestationResponse> {
    return this.request(
      `/services/reports/curator/group-attestation-for-student/${this.requireStudentId()}`
    )
  }

  getFinalMarks(): Promise<AcademicRecord> {
    return this.request(
      `/services/students/${this.requireStudentId()}/attestation`
    )
  }

  getAds(): Promise<NotificationsResponse[]> {
    return this.request('/services/people/organization/news/last/10')
  }

  async getOrganization(): Promise<DiaryOrganization> {
    const raw = await this.request<Record<string, unknown>>(
      '/services/people/organization'
    )
    return mapDiaryOrganization(raw)
  }

  restoreSession(studentId: number): void {
    this.studentId = studentId
  }

  private requireStudentId(): number {
    if (this.studentId === null) {
      throw new DiaryClientError('Direct diary session is not initialized', 401)
    }

    return this.studentId
  }

  private createLoginResult(
    auth: UserData,
    account: PersonResponse,
    responseHeaders: Record<string, string>[],
    login?: string
  ): DiaryLoginResult {
    const tenant = auth.tenants[auth.tenantName]
    const student = tenant?.studentRole.students[0]
    const organization = tenant?.settings.organization
    const person = account.persons[0]

    if (!tenant) {
      throw new DiaryClientError(
        `Login response has no tenant "${auth.tenantName}"`,
        502
      )
    }
    if (!student) {
      throw new DiaryClientError('Login response has no student', 502)
    }
    if (typeof student.id !== 'number') {
      throw new DiaryClientError('Login response has invalid student id', 502)
    }
    if (!organization) {
      throw new DiaryClientError('Login response has no organization', 502)
    }

    this.studentId = student.id

    return {
      user: {
        id: BigInt(student.id),
        groupId: BigInt(student.groupId),
        groupName: student.groupName,
        organization: {
          abbreviation: organization.abbreviation,
          addressSettlement:
            organization.actualAddress ||
            organization.legalAddress ||
            organization.address.mailAddress
        },
        login: (login ?? person?.login ?? '').toLowerCase(),
        phone: person?.phone,
        birthday: person?.birthday ?? '',
        firstName: person?.firstName ?? student.firstName,
        lastName: person?.lastName ?? student.lastName,
        middleName: person?.middleName ?? student.middleName,
        // This is only a local logged-in marker. Direct requests use the native
        // cookie jar and never send this value over the network.
        token: 'direct-session'
      },
      responseHeaders
    }
  }

  private async requestWithResponse<T>(
    path: string,
    options: { method?: 'GET' | 'POST'; body?: unknown } = {}
  ): Promise<DiaryHttpResponse<T>> {
    const origin = this.baseUrl.replace(/\/$/, '')
    const response = await this.transport.request<T>({
      method: options.method ?? 'GET',
      url: `${origin}${path}`,
      headers: {
        ...JSON_HEADERS,
        // Wallarm на части регионов (Калуга) режет API-POST без Referer.
        Referer: `${origin}/`
      },
      body: options.body
    })

    if (response.status < 200 || response.status >= 300) {
      throw new DiaryClientError(
        `Diary request failed with status ${response.status}`,
        response.status
      )
    }

    return response
  }

  private async request<T>(
    path: string,
    options: { method?: 'GET' | 'POST'; body?: unknown } = {},
    onResponse?: (response: DiaryHttpResponse<T>) => void
  ): Promise<T> {
    const response = await this.requestWithResponse<T>(path, options)

    onResponse?.(response)

    return response.data
  }
}
