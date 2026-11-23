"use client"

import { useState } from "react"
import { useAuth } from "@/lib/auth"
import { apiGet } from "@/lib/auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"

type SearchUser = {
  id: string
  username: string | null
  firstName: string | null
  lastName: string | null
  email?: string
  role?: string
}

export default function UsersPage() {
  const [users, setUsers] = useState<SearchUser[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState("")
  const { state } = useAuth()

  const fetchUsers = async () => {
    setLoading(true)
    try {
      const data = await apiGet<SearchUser[]>(`/api/usernames/search?q=${encodeURIComponent(search)}`)
      setUsers(Array.isArray(data) ? data : [])
    } catch {
      setUsers([])
    } finally {
      setLoading(false)
    }
  }

  const isAdmin = state.user?.role === "admin"

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
          <p className="text-muted-foreground">Manage platform users and their accounts.</p>
        </div>
        {isAdmin && (
          <Button>Invite User</Button>
        )}
      </div>

      <div className="flex flex-col lg:flex-row gap-4">
        <div className="flex-1">
          <Input
            placeholder="Search users by username or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button onClick={fetchUsers} disabled={loading}>
          {loading ? "Loading..." : "Search"}
        </Button>
      </div>

      <div className="rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">Avatar</TableHead>
              <TableHead>Username</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead className="text-center">Role</TableHead>
              <TableHead className="text-center">Status</TableHead>
              {isAdmin && <TableHead className="w-24 text-center">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => (
              <TableRow key={user.id}>
                <TableCell>
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary text-sm font-medium">
                    {user.username?.charAt(0).toUpperCase() ?? "?"}
                  </div>
                </TableCell>
                <TableCell className="font-medium">{user.username ?? "—"}</TableCell>
                <TableCell>
                  <div className="text-sm font-medium">{user.firstName ?? ""} {user.lastName ?? ""}</div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{user.email}</TableCell>
                <TableCell className="text-center">
                  <Badge variant={user.role === "admin" ? "destructive" : "secondary"}>
                    {user.role}
                  </Badge>
                </TableCell>
                <TableCell className="text-center">
                  <Badge variant="default" className="h-5 w-5 rounded-full bg-green-500" />
                </TableCell>
                {isAdmin && (
                  <TableCell className="text-center">
                    <Button variant="outline" size="sm">Block</Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
            {users.length === 0 && (
              <TableRow>
                <TableCell colSpan={isAdmin ? 7 : 6} className="text-center py-8 text-muted-foreground">
                  No users found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
