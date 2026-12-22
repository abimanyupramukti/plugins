# Signing: certificates, profiles, bundle IDs, devices

How to list, create, revoke and delete signing certificates, provisioning profiles, bundle IDs, capabilities and registered devices. All facts `[docs 2026-11-09]` unless tagged. Read from: `certificates`, `profiles`, `bundle-ids`, `bundle-id-capabilities`, `devices`, `certificatetype`, `post-v1-profiles`, `delete-v1-certificates-_id_`, `delete-v1-bundleids-_id_`, `certificatecreaterequest`, `profilecreaterequest`, `devicecreaterequest`, `bundleidcreaterequest`, `bundleidcapabilitycreaterequest`.

## Access limits

Individual API keys cannot call the provisioning endpoints `[docs 2026-10-09]`
(`creating-api-keys-for-app-store-connect-api`), so use a team key with a role that
allows them; a 403 means the role does not `[inferred]`.

## Certificates

`GET /v1/certificates` lists and returns `certificateContent` (base64, hidden by `asc.mts`); filters
`filter[certificateType]`, `filter[displayName]`, `filter[serialNumber]`, `filter[id]`.
Attributes: `name`, `displayName`, `certificateType`, `platform`, `serialNumber`,
`expirationDate`, `activated`. Create with `POST /v1/certificates`: required
`attributes.certificateType` and `attributes.csrContent` (a certificate signing request
the user generated; the private key stays on their machine). Common types: `IOS_DEVELOPMENT`,
`IOS_DISTRIBUTION`, `DEVELOPMENT`, `DISTRIBUTION`, `MAC_APP_DISTRIBUTION`,
`MAC_INSTALLER_DISTRIBUTION`, `DEVELOPER_ID_APPLICATION_G2`; the full list is `certificatetype`.
`PATCH /v1/certificates/{id}` accepts `activated`. `DELETE /v1/certificates/{id}` revokes a
lost, stolen, compromised or expiring certificate; revoking is hard to undo, and profiles
that contain it stop working `[inferred]`.

## Bundle IDs and capabilities

`GET /v1/bundleIds` lists; `POST /v1/bundleIds` needs `attributes.identifier`,
`attributes.name` and `attributes.platform` (`IOS`, `MAC_OS`, `UNIVERSAL`),
optional `seedId`. `PATCH` changes only `name`. `DELETE` works only for development
bundle IDs, never for one an app in App Store Connect uses. Capabilities:
`POST /v1/bundleIdCapabilities` with `attributes.capabilityType` (`capabilitytype`),
optional `settings`, and `relationships.bundleId`; `PATCH` changes settings; `DELETE` disables.

## Devices

`GET /v1/devices`. Register with `POST /v1/devices`: required `name`, `platform`
(`IOS`, `MAC_OS`, `UNIVERSAL`) and `udid`. `PATCH /v1/devices/{id}` changes `name` and
`status` (`ENABLED`, `DISABLED`). The docs list no delete endpoint for devices, so disable
rather than remove. Read-only attributes: `deviceClass` (`IPHONE`, `IPAD`, `APPLE_WATCH`,
`APPLE_TV`, `MAC`, `APPLE_VISION_PRO`, `IPOD`), `model`, `addedDate`.

## Profiles

`GET /v1/profiles` lists and returns `profileContent` (base64, hidden by `asc.mts`); related lists:
`/v1/profiles/{id}/bundleId`, `/certificates`, `/devices`. Attributes: `name`, `profileType`,
`profileState` (`ACTIVE`, `INVALID`), `uuid`, `expirationDate`, `platform`. Create with
`POST /v1/profiles`: required `name`, `profileType`, `relationships.bundleId` and
`relationships.certificates` (list); `relationships.devices` is optional and applies to
development and ad hoc types `[inferred]`. Types: `IOS_APP_DEVELOPMENT`, `IOS_APP_STORE`,
`IOS_APP_ADHOC`, `IOS_APP_INHOUSE`, the `MAC_`, `TVOS_` and `MAC_CATALYST_` variants.
`DELETE /v1/profiles/{id}` deletes one. There is no regenerate call in the docs: to
refresh an `INVALID` profile, delete it and create it again with the same bundle ID and
certificates `[inferred]`.
