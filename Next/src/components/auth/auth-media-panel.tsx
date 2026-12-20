"use client"

import Image from "next/image"
import { Alert, AlertBody, AlertIcon } from "@NamelessLiberty/hephaestus"

export interface AuthMediaPanelProps {
  error: string | null
  onClearError: () => void
  imageSrc?: string
  imageAlt?: string
}

export function AuthMediaPanel({
  error,
  onClearError,
  imageSrc = "/eleuthia-clean.png",
  imageAlt = "Eleuthia",
}: AuthMediaPanelProps) {
  return (
    <div className="relative hidden overflow-hidden border-l bg-background md:flex md:items-center md:justify-center">
      <Image src={imageSrc} alt={imageAlt} fill className="object-cover" priority />
      {error ? (
        <div className="absolute inset-x-4 bottom-4 z-10">
          <Alert priority="ultra" duration={0} onClose={onClearError} className="border-(--color-negative-vibrant)">
            <AlertIcon />
            <AlertBody>{error}</AlertBody>
          </Alert>
        </div>
      ) : null}
    </div>
  )
}
