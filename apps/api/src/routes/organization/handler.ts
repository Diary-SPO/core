import { API_CODES, API_ERRORS, ApiError } from '@api'
import { SERVER_URL } from '@config'
import { mapDiaryOrganization } from '@diary-spo/diary-client'
import { HeadersWithCookie } from '@utils'
import type { Optional } from 'sequelize'
import { fetcher } from 'src/utils/fetcher'
import { DiaryUserModel } from '../../models/DiaryUser'
import { GroupModel } from '../../models/Group'
import { SPOModel, type SPOModelType } from '../../models/SPO'

interface Data {
  cookie: string
  userId: bigint
}

export type OrganizationResponse = ReturnType<typeof mapDiaryOrganization>

const getOrganization = async ({
  cookie,
  userId
}: Data): Promise<OrganizationResponse> => {
  const path = `${SERVER_URL}/services/people/organization`

  let response: Record<string, unknown> | null = null
  try {
    const rawResponse = await fetcher.get(path, {
      headers: HeadersWithCookie(cookie)
    })
    response = await rawResponse.json<Record<string, unknown>>()
  } catch {
    response = null
  }

  if (response) {
    const organization = mapDiaryOrganization(response)

    const saveData: Optional<SPOModelType, 'id'> = {
      abbreviation: organization.abbreviation ?? '',
      name: organization.name,
      shortName: organization.shortName ?? organization.name,
      actualAddress:
        organization.actualAddress ??
        organization.mailAddress ??
        organization.legalAddress ??
        '',
      email: organization.email ?? '',
      site: organization.site ?? '',
      phone: organization.phone ?? '',
      type: typeof response.type === 'string' ? response.type : '',
      directorName: organization.directorName ?? '',
      organizationId:
        typeof response.organizationId === 'string'
          ? response.organizationId
          : ''
    }

    if (saveData.organizationId) {
      SPOModel.findOne({
        where: {
          organizationId: saveData.organizationId
        }
      }).then((result) => {
        if (!result) return
        result.update(saveData)
      })
    }

    return organization
  }

  const localData = (
    await SPOModel.findOne({
      where: {
        id: (
          await GroupModel.findByPk(
            (
              await DiaryUserModel.findByPk(userId)
            )?.groupId
          )
        )?.spoId
      }
    })
  )?.toJSON()

  if (!localData) {
    throw new ApiError(
      API_ERRORS.DATA_NOT_FOUND,
      API_CODES.INTERNAL_SERVER_ERROR
    )
  }

  return mapDiaryOrganization({
    name: localData.name,
    shortName: localData.shortName,
    abbreviation: localData.abbreviation,
    phone: localData.phone,
    email: localData.email,
    site: localData.site,
    directorName: localData.directorName,
    actualAddress: localData.actualAddress
  })
}

export default getOrganization
