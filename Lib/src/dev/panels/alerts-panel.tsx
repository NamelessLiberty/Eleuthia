"use client"

import React, { useState } from "react"
import { IconAlertTriangle, IconTrash } from "@NamelessLiberty/hephaestus/icons"
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Switch, toast, useAlertBus, type AlertPriority } from "@NamelessLiberty/hephaestus"

const PRIORITIES: AlertPriority[] = ["none", "low", "medium", "high", "ultra"]

export function AlertsPanel() {
  const { alerts, addAlert, clearAlerts } = useAlertBus()
  const [header, setHeader] = useState("DevTools Alert")
  const [body, setBody] = useState("This is a test alert triggered from Eleuthia DevTools.")
  const [duration, setDuration] = useState("4000")
  const [closable, setClosable] = useState(true)

  const triggerPriority = (priority: AlertPriority) => {
    const parsedDuration = Number(duration)
    addAlert({
      priority,
      header: header.trim() || undefined,
      body: body.trim() || `Priority: ${priority}`,
      duration: Number.isFinite(parsedDuration) && parsedDuration > 0 ? parsedDuration : undefined,
      closable,
    })
  }

  return (
    <div className="space-y-3 p-3 h-full overflow-y-auto">
      <Card>
        <CardHeader>
          <div className="gap-2 flex items-center justify-between">
            <div className="gap-2 flex items-center">
              <IconAlertTriangle className="size-4 text-amber-400" />
              <CardTitle className="text-xs font-mono">AlertBus &amp; Toast Tester</CardTitle>
            </div>
            <div className="gap-2 flex items-center">
              <Badge>{alerts.length} active</Badge>
              <Button variant="ghost" onClick={clearAlerts}>
                <IconTrash className="size-3.5" />
                <span>Clear All</span>
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="gap-3 sm:grid-cols-2 grid grid-cols-1">
            <div className="space-y-1.5">
              <Label>Header</Label>
              <Input value={header} onChange={(e) => setHeader(e.target.value)} placeholder="Alert header" />
            </div>
            <div className="space-y-1.5">
              <Label>Duration (ms, 0 = sticky)</Label>
              <Input value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="4000" />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Body</Label>
            <Input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Alert message body" />
          </div>

          <div className="gap-2 flex items-center">
            <Switch id="alert-closable" checked={closable} onCheckedChange={setClosable} />
            <Label htmlFor="alert-closable">Closable</Label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="py-2.5">
          <CardTitle className="text-xs font-mono">Trigger AlertBus by Priority</CardTitle>
        </CardHeader>
        <CardContent className="gap-2 pt-0 pb-3 flex flex-wrap">
          {PRIORITIES.map((priority) => (
            <Button key={priority} variant="outline" onClick={() => triggerPriority(priority)} className="capitalize">
              {priority}
            </Button>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="py-2.5">
          <CardTitle className="text-xs font-mono">Trigger Toast Variants</CardTitle>
        </CardHeader>
        <CardContent className="gap-2 pt-0 pb-3 flex flex-wrap">
          <Button variant="outline" onClick={() => toast(header || "Default toast", { description: body })}>
            default
          </Button>
          <Button variant="outline" onClick={() => toast.success(header || "Success", { description: body })}>
            success
          </Button>
          <Button variant="outline" onClick={() => toast.info(header || "Info", { description: body })}>
            info
          </Button>
          <Button variant="outline" onClick={() => toast.warning(header || "Warning", { description: body })}>
            warning
          </Button>
          <Button variant="outline" onClick={() => toast.error(header || "Error", { description: body })}>
            error
          </Button>
          <Button variant="outline" onClick={() => toast.loading(header || "Loading...", { description: body })}>
            loading
          </Button>
          <Button variant="ghost" onClick={() => toast.dismiss()}>
            dismiss all
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
