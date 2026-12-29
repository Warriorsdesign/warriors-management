"use client";

import React, { Suspense } from "react";
import { AuthExperience } from "@/components/auth/AuthSplitLayout";

export default function LoginPage() {
  return (
    <Suspense>
      <AuthExperience initialMode="login" />
    </Suspense>
  );
}
