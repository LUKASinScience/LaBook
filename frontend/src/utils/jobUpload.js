import { uploadJobBundle } from './api.js'

/** Uploads one or more files into a job bundle (script/log/output), parsing
 * sbatch scripts / job logs server-side when possible. Shared by
 * ActivityModal (upload while editing an activity) and AnalysisPanel
 * (upload directly from the Compute Jobs table) so the logic exists once. */
export async function uploadJobFiles(entryId, bundleId, files, tag) {
  const uploaded = []
  for (const f of Array.from(files || [])) {
    const att = await uploadJobBundle(entryId, bundleId, f, tag)
    uploaded.push({ ...att, tag })
  }
  return uploaded
}
