"use client";

import React, { useState } from "react";
import { Control, FieldValues, Path } from "react-hook-form";
import { Eye, EyeOff } from "lucide-react";
import {
  FormControl,
  FormField as UIFormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";

interface FormFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  placeholder?: string;
  type?: "text" | "email" | "password";
  autoComplete?: string;
  disabled?: boolean;
  showPasswordToggle?: boolean;
}

const FormField = <T extends FieldValues,>({
  name,
  placeholder,
  label,
  control,
  type = "text",
  autoComplete,
  disabled = false,
  showPasswordToggle = true,
}: FormFieldProps<T>) => {
  const [showPassword, setShowPassword] = useState(false);
  const isPasswordField = type === "password";
  const resolvedType =
    isPasswordField && showPasswordToggle && showPassword ? "text" : type;

  return (
    <UIFormField
      name={name}
      control={control}
      render={({ field }) => (
        <FormItem>
          <FormLabel className="label">{label}</FormLabel>
          <div className="relative">
            <FormControl>
              <Input
                className={
                  isPasswordField && showPasswordToggle
                    ? "input pr-12"
                    : "input"
                }
                type={resolvedType}
                placeholder={placeholder}
                autoComplete={autoComplete}
                disabled={disabled}
                {...field}
              />
            </FormControl>
            {isPasswordField && showPasswordToggle && (
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={disabled}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-light-400 hover:text-light-100 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-200"
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            )}
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};

export default FormField;
