"use client"

import * as React from "react"
import { useState } from "react"
import { toast } from "@d20/ui/toast"
import { banUser } from "@/app/_actions/ban-user"
import { CopyEmailButton } from "@/components/admin/copy-email-button"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@d20/ui/alert-dialog"
import { Avatar, AvatarFallback, AvatarImage } from "@d20/ui/avatar"
import { Button } from "@d20/ui/button"
import { Input } from "@d20/ui/input"
import { Label } from "@d20/ui/label"
import { Swap } from "@d20/ui/presence"
import { initials } from "@d20/ui/utils"

const PAGE_SIZE = 50
const DATE_FMT = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" })
const NUM_FMT = new Intl.NumberFormat("en-US")

function displayNameOf(user: Pick<User, "firstName" | "lastName" | "username" | "email">) {
  const full = [user.firstName, user.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ")
  return full || user.username?.trim() || user.email?.trim() || "Unnamed Player"
}

function formatJoined(date: string | null) {
  if (!date) return "—"
  const parsed = Date.parse(date)
  if (!Number.isFinite(parsed) || parsed <= 0) return "—"
  return DATE_FMT.format(parsed)
}

interface User {
  id: string
  email: string | undefined
  username: string | null
  firstName: string | null
  lastName: string | null
  imageUrl: string
  createdAt: string
  isAdmin: boolean
  banned: boolean
  publicMetadata?: {
    banReason?: string
  }
}

interface AdminUserListProps {
  initialUsers: User[]
}

export function AdminUserList({ initialUsers }: AdminUserListProps) {
  const [users, setUsers] = useState<User[]>(initialUsers)
  const [page, setPage] = useState(0)
  const [showBanDialog, setShowBanDialog] = useState(false)
  const [selectedUser, setSelectedUser] = useState<User | null>(null)
  const [banReason, setBanReason] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  const pageCount = Math.max(1, Math.ceil(users.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const startIndex = currentPage * PAGE_SIZE
  const visibleUsers = users.slice(startIndex, startIndex + PAGE_SIZE)

  const handleBanClick = (user: User) => {
    setSelectedUser(user)
    setShowBanDialog(true)
  }

  const handleBanConfirm = async () => {
    if (!selectedUser) return

    setIsLoading(true)
    try {
      const result = await banUser(selectedUser.id, banReason)

      if (result.success) {
        // Update the local users state
        setUsers(
          users.map((user) => {
            if (user.id === selectedUser.id) {
              return {
                ...user,
                banned: !user.banned,
                publicMetadata: {
                  ...user.publicMetadata,
                  banReason: !user.banned ? banReason : undefined,
                },
              }
            }
            return user
          })
        )

        toast.success(selectedUser.banned ? "User unbanned successfully" : "User banned successfully")
        setShowBanDialog(false)
        setBanReason("")
      } else {
        toast.error(`Failed to manage user ban status: ${result.error}`)
      }
    } catch {
      toast.error("An error occurred while managing user ban status")
    } finally {
      setIsLoading(false)
    }
  }

  const selectedLabel = selectedUser ? displayNameOf(selectedUser) : ""

  return (
    <>
      <section className="up-panel">
        {users.length === 0 ? (
          <p className="up-empty p-6">No players yet.</p>
        ) : (
          <>
            <div className="up-table">
              <table>
                <thead>
                  <tr>
                    <th>Player</th>
                    <th>Email</th>
                    <th>Username</th>
                    <th>Joined</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {visibleUsers.map((user, index) => {
                    const name = displayNameOf(user)
                    return (
                      <React.Fragment key={user.id}>
                        <tr className={index < 40 ? "enter-fade" : undefined} style={{ "--i": Math.min(index, 8) } as React.CSSProperties}>
                          <td className="min-w-[160px]">
                            <div className="flex min-w-0 items-start gap-2.5">
                              <Avatar className="mt-0.5 size-7 shrink-0">
                                {user.imageUrl ? <AvatarImage src={user.imageUrl} alt={name} /> : null}
                                <AvatarFallback>{initials(name)}</AvatarFallback>
                              </Avatar>
                              <span dir="auto" className="min-w-0 [overflow-wrap:anywhere]">
                                {name}
                              </span>
                            </div>
                          </td>
                          <td className="min-w-[180px] max-w-[260px] [overflow-wrap:anywhere]">
                            {user.email ? (
                              <span className="inline-flex items-center gap-1">
                                <span>{user.email}</span>
                                <CopyEmailButton email={user.email} />
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="min-w-[130px] max-w-[180px] [overflow-wrap:anywhere]">{user.username || "—"}</td>
                          <td className="whitespace-nowrap tabular-nums">{formatJoined(user.createdAt)}</td>
                          <td>
                            <Swap id={user.isAdmin ? "admin" : user.banned ? "banned" : "user"} motion="pop" asChild>
                              {user.isAdmin ? (
                                <span className="up-pill is-accent whitespace-nowrap">Admin</span>
                              ) : user.banned ? (
                                <span className="up-pill is-bad whitespace-nowrap">Banned</span>
                              ) : (
                                <span className="up-pill whitespace-nowrap">Player</span>
                              )}
                            </Swap>
                          </td>
                          <td align="right">
                            {!user.isAdmin && (
                              <Button
                                variant="plain"
                                className={user.banned ? "up-btn is-xs whitespace-nowrap" : "up-btn is-xs is-bad whitespace-nowrap"}
                                onClick={() => handleBanClick(user)}
                                disabled={isLoading}
                              >
                                <Swap id={user.banned ? "unban" : "ban"} as="span">
                                  {user.banned ? "Unban User" : "Ban User"}
                                </Swap>
                              </Button>
                            )}
                          </td>
                        </tr>
                      </React.Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {pageCount > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--up-line)] px-4 py-3 font-sans text-xs text-[var(--up-muted)]">
                <span className="tabular-nums">
                  Showing {NUM_FMT.format(startIndex + 1)}–{NUM_FMT.format(Math.min(startIndex + PAGE_SIZE, users.length))} of {NUM_FMT.format(users.length)}
                </span>
                <div className="flex items-center gap-2">
                  <Button variant="plain" className="up-btn is-xs" disabled={currentPage === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                    Previous
                  </Button>
                  <span className="tabular-nums">
                    Page {NUM_FMT.format(currentPage + 1)} of {NUM_FMT.format(pageCount)}
                  </span>
                  <Button variant="plain" className="up-btn is-xs" disabled={currentPage >= pageCount - 1} onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}>
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <AlertDialog open={showBanDialog} onOpenChange={setShowBanDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{selectedUser?.banned ? "Unban User" : "Ban User"}</AlertDialogTitle>
            <AlertDialogDescription className="[overflow-wrap:anywhere]">
              {selectedUser?.banned ? (
                <>Are you sure you want to unban {selectedLabel}?</>
              ) : (
                <>Are you sure you want to ban {selectedLabel}? This action can be undone later.</>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {!selectedUser?.banned && (
            <div className="py-4">
              <Label htmlFor="reason">Reason for Ban (Optional)</Label>
              <Input id="reason" maxLength={280} value={banReason} onChange={(e) => setBanReason(e.target.value)} placeholder="Why they are banned" />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setShowBanDialog(false)
                setBanReason("")
              }}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant={selectedUser?.banned ? "primary" : "destructive"}
              onClick={handleBanConfirm}
              disabled={isLoading}
              loading={isLoading}
              loadingLabel={selectedUser?.banned ? "Unbanning…" : "Banning…"}
            >
              {selectedUser?.banned ? "Unban User" : "Ban User"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
