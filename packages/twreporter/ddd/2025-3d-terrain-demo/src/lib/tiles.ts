import * as Cesium from 'cesium'
import { source } from '../constants/imagery'
import { createRecolorProvider } from './recolor'

export function parseParams(paramStr: string): Record<string, string> {
  const params: Record<string, string> = {}
  paramStr.split(';').forEach((p) => {
    const [key, ...rest] = p.split('=')
    if (key && rest.length) params[key.trim()] = rest.join('=').trim()
  })
  return params
}

export function parseRectangle(value: string): Cesium.Rectangle | undefined {
  const [west, south, east, north] = value.split(',').map(Number)
  if ([west, south, east, north].some((v) => !Number.isFinite(v))) return
  return Cesium.Rectangle.fromDegrees(west, south, east, north)
}

function createOffsetTilingScheme(
  p: Record<string, string>,
): Cesium.WebMercatorTilingScheme | undefined {
  const offsetX = p.offsetX ? Number(p.offsetX) : 0
  const offsetY = p.offsetY ? Number(p.offsetY) : 0
  if (offsetX === 0 && offsetY === 0) return undefined

  const R = 6378137.0
  const maxMeters = R * Math.PI
  const dx = (offsetX * Math.PI * R) / 180
  const dy = (offsetY * Math.PI * R) / 180

  return new Cesium.WebMercatorTilingScheme({
    rectangleSouthwestInMeters: new Cesium.Cartesian2(
      -maxMeters + dx,
      -maxMeters + dy,
    ),
    rectangleNortheastInMeters: new Cesium.Cartesian2(
      maxMeters + dx,
      maxMeters + dy,
    ),
  })
}

function createWmtsProvider(
  raw: string,
): Cesium.UrlTemplateImageryProvider | Cesium.WebMapTileServiceImageryProvider {
  const [url, ...rest] = raw.split(';')
  const p = parseParams(rest.join(';'))
  const trimmedUrl = url.trim()

  // RESTful template URL — use UrlTemplateImageryProvider for reliability,
  // since many WMTS servers (e.g. Academia Sinica) only support RESTful, not KVP.
  if (
    trimmedUrl.includes('{TileMatrix}') ||
    trimmedUrl.includes('{TileCol}') ||
    trimmedUrl.includes('{TileRow}')
  ) {
    const cesiumUrl = trimmedUrl
      .replace('{TileMatrix}', '{z}')
      .replace('{TileCol}', '{x}')
      .replace('{TileRow}', '{y}')

    return new Cesium.UrlTemplateImageryProvider({
      url: cesiumUrl,
      maximumLevel: p.maximumLevel ? Number(p.maximumLevel) : undefined,
      rectangle: p.rectangle ? parseRectangle(p.rectangle) : undefined,
      tilingScheme: createOffsetTilingScheme(p),
    })
  }

  return new Cesium.WebMapTileServiceImageryProvider({
    url: trimmedUrl,
    layer: p.layer ?? '',
    style: p.style ?? 'default',
    tileMatrixSetID: p.tileMatrixSetID ?? 'GoogleMapsCompatible',
    format: p.format ?? 'image/png',
    maximumLevel: p.maximumLevel ? Number(p.maximumLevel) : undefined,
    rectangle: p.rectangle ? parseRectangle(p.rectangle) : undefined,
    tilingScheme: createOffsetTilingScheme(p),
  })
}

function createWmsProvider(
  raw: string,
): Cesium.WebMapServiceImageryProvider {
  const [url, ...rest] = raw.split(';')
  const p = parseParams(rest.join(';'))

  return new Cesium.WebMapServiceImageryProvider({
    url: url.trim(),
    layers: p.layers ?? '',
    parameters: {
      format: p.format ?? 'image/png',
      transparent: p.transparent ?? 'true',
    },
    maximumLevel: p.maximumLevel ? Number(p.maximumLevel) : undefined,
    rectangle: p.rectangle ? parseRectangle(p.rectangle) : undefined,
    tilingScheme: createOffsetTilingScheme(p),
  })
}

function createUrlTemplateProvider(
  tile: string,
): Cesium.UrlTemplateImageryProvider | null {
  const pattern = /^([^.;]+)(?:\.([^;]+))?(?:;(.+))?$/
  const match = tile.match(pattern)
  if (!match) return null

  const tileName = match[1]
  const tileExt = match[2] ?? 'png'
  const paramStr = match[3] ?? ''

  const p = parseParams(paramStr)
  const maximumLevel = p.maximumLevel
    ? Number(p.maximumLevel)
    : Number(paramStr) || 19

  return new Cesium.UrlTemplateImageryProvider({
    url: `${source.selfhostedBaseUrl}/${tileName}/{z}/{x}/{y}.${tileExt}`,
    maximumLevel,
    rectangle: p.rectangle ? parseRectangle(p.rectangle) : undefined,
  })
}

function createCustomUrlProvider(
  raw: string,
): Cesium.UrlTemplateImageryProvider {
  const [url, ...rest] = raw.split(';')
  const p = parseParams(rest.join(';'))

  return new Cesium.UrlTemplateImageryProvider({
    url: url.trim(),
    minimumLevel: p.minimumLevel ? Number(p.minimumLevel) : undefined,
    maximumLevel: p.maximumLevel ? Number(p.maximumLevel) : undefined,
    rectangle: p.rectangle ? parseRectangle(p.rectangle) : undefined,
    tilingScheme: createOffsetTilingScheme(p),
  })
}

export function createTileProvider(
  tile: string,
): Cesium.ImageryProvider | null {
  if (tile.startsWith('wmts:')) return createWmtsProvider(tile.slice(5))
  if (tile.startsWith('wms:')) return createWmsProvider(tile.slice(4))
  if (tile.startsWith('url:')) return createCustomUrlProvider(tile.slice(4))
  if (tile.startsWith('recolor:')) return createRecolorProvider(tile.slice(8))
  return createUrlTemplateProvider(tile)
}
