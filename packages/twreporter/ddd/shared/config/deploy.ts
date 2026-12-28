import { existsSync, readdirSync } from 'node:fs'
import { basename, join, posix, relative, sep } from 'node:path'
import { Storage } from '@google-cloud/storage'
import { withComponentVersion } from '../src/utils/graphic/component-name.ts'
import type { ComponentConfig } from './vite.ts'

const immutable = 'public, max-age=31536000, immutable'
const noCache = 'no-cache'

export async function deployProject(
  components: Record<string, ComponentConfig>,
  { stylesDirectory }: { stylesDirectory?: string } = {},
) {
  const { BUCKET, RELEASE, GOOGLE_CLOUD_PROJECT } = process.env
  if (
    !BUCKET?.startsWith('gs://') ||
    (RELEASE !== 'dev' && RELEASE !== 'prod')
  ) {
    throw new Error('Set BUCKET and RELEASE to a dev or prod destination.')
  }
  const production = RELEASE === 'prod'
  const bucketPath = BUCKET.replace(/^gs:\/\//, '')
  const [bucketName, ...prefix] = bucketPath.split('/')
  if (!bucketName) throw new Error('BUCKET must include the bucket name.')

  const bucket = new Storage({
    projectId: GOOGLE_CLOUD_PROJECT ?? 'news-lab-403404',
  }).bucket(bucketName)
  const publicRoot = production
    ? `https://${bucketPath}`
    : `https://storage.googleapis.com/${bucketPath}`

  function uploadArtifact(path: string, destination: string) {
    return bucket.upload(path, {
      destination,
      metadata: { cacheControl: immutable },
    })
  }

  async function uploadDirectory(source: string, directory: string) {
    const destination = posix.join(...prefix, directory)
    const files = readdirSync(source, {
      recursive: true,
      withFileTypes: true,
    }).filter((entry) => entry.isFile())
    await Promise.all(
      files.map((entry) => {
        const path = join(entry.parentPath, entry.name)
        const objectName = relative(source, path).split(sep).join('/')
        return bucket.upload(path, {
          destination: `${destination}/${objectName}`,
          metadata: { cacheControl: noCache },
        })
      }),
    )
  }

  const releases = Object.entries(components).map(
    ([name, { outputDirectory, version }]) => {
      const versioned = version !== undefined
      const directory = withComponentVersion(outputDirectory, version)
      const localDirectory = `dist/${directory}`
      const files = existsSync(localDirectory)
        ? readdirSync(localDirectory)
        : []
      const entryPrefix = `${versioned ? 'embed' : name}-`
      const archive = files.find(
        (file) =>
          file.startsWith(entryPrefix) &&
          /^\d+\.js$/.test(file.slice(entryPrefix.length)),
      )
      if (!archive) {
        throw new Error(`Build the project before deploying ${name}.`)
      }
      const destination = posix.join(...prefix, directory)
      return {
        destination,
        archive,
        versioned,
        schemaFile: `${localDirectory}/schema.json`,
        artifacts: files
          .filter(
            (file) =>
              !versioned || (file !== 'embed.js' && file !== 'schema.json'),
          )
          .map((file) => `${localDirectory}/${file}`),
      }
    },
  )
  for (const { artifacts, destination } of releases) {
    await Promise.all(
      artifacts.map((path) =>
        uploadArtifact(path, `${destination}/${basename(path)}`),
      ),
    )
  }

  if (stylesDirectory) await uploadDirectory(stylesDirectory, 'styles')
  await uploadDirectory('storybook-static', 'storybook')

  for (const { destination, schemaFile, versioned } of releases) {
    if (versioned) {
      await bucket.upload(schemaFile, {
        destination: `${destination}/schema.json`,
        metadata: { cacheControl: noCache },
      })
    }
  }

  for (const { destination, archive, versioned } of releases) {
    if (versioned) {
      await bucket
        .file(`${destination}/${archive}`)
        .copy(`${destination}/embed.js`, {
          cacheControl: noCache,
          contentType: 'text/javascript; charset=utf-8',
        })
    }
  }

  console.log(`Storybook: ${publicRoot}/storybook/index.html`)
}
