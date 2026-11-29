"use server"

import { updateTag } from "next/cache"
import { requireAdmin } from "@/lib/auth-utils"
import { settingCacheTag } from "@/lib/setting-cache"
import {
  addReviewNote,
  deleteReviewNote,
  type ReviewNoteTargetType,
  toggleReviewNoteResolved,
} from "@/lib/wiki-adventures/review-notes"
import {
  listStudioAdventures,
  loadStudioAdventureModel,
  saveStudioLocalFile,
} from "@/lib/wiki-adventures/studio-loader"

async function assertAdmin() {
  const result = await requireAdmin()
  if (!result.isAdmin) throw new Error("Unauthorized")
}

export async function listStudioAdventuresAction() {
  await assertAdmin()
  return listStudioAdventures()
}

export async function loadStudioAdventureAction(settingId: string, planId: string) {
  await assertAdmin()
  return loadStudioAdventureModel(settingId, planId)
}

export async function saveStudioFileAction(input: {
  settingId: string
  planId: string
  path: string
  content: string
}) {
  await assertAdmin()
  const result = saveStudioLocalFile(input.settingId, input.planId, input.path, input.content)
  if (result.ok) {
    updateTag(settingCacheTag(input.settingId))
  }
  return result
}

export async function addReviewNoteAction(input: {
  settingId: string
  planId: string
  targetType: ReviewNoteTargetType
  targetId: string
  targetLabel: string
  sourcePath?: string
  text: string
}) {
  await assertAdmin()
  const notes = addReviewNote(input.settingId, input.planId, {
    targetType: input.targetType,
    targetId: input.targetId,
    targetLabel: input.targetLabel,
    sourcePath: input.sourcePath,
    text: input.text,
  })
  return notes
}

export async function toggleReviewNoteAction(input: { settingId: string; planId: string; noteId: string }) {
  await assertAdmin()
  return toggleReviewNoteResolved(input.settingId, input.planId, input.noteId)
}

export async function deleteReviewNoteAction(input: { settingId: string; planId: string; noteId: string }) {
  await assertAdmin()
  return deleteReviewNote(input.settingId, input.planId, input.noteId)
}
