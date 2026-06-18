"use client";

import { useState } from "react";
import { useCreate, useNotification } from "@refinedev/core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetClose } from "@/components/ui/sheet";
import { DialogFooter } from "@/components/ui/dialog";
import { XIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type AddUserFormProps = {
  onCreated?: () => void;
};

const ROLE_OPTIONS = [
  { value: "HR Admin", label: "HR Admin" },
  { value: "Payroll Admin", label: "Payroll Admin" },
  { value: "Manager", label: "Manager" },
  { value: "Finance / Accounts", label: "Finance / Accounts" },
  { value: "compliance", label: "Compliance Officer" },
  { value: "System Administrator", label: "System Administrator" },
];

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "invited", label: "Invited" },
  { value: "disabled", label: "Disabled" },
];

export const AddUserForm: React.FC<AddUserFormProps> = ({ onCreated }) => {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("HR Admin");
  const [status, setStatus] = useState("active");
  const [password, setPassword] = useState("");

  const { open } = useNotification();

  const { mutate: create, mutation } = useCreate();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    create(
      {
        resource: "users",
        values: {
          name: `${firstName} ${lastName}`.trim(),
          email,
          role,
          status,
          password: password || undefined,
        },
      },
      {
        onSuccess: () => {
          open?.({ type: "success", message: "User created", description: "The user was created successfully." });
          setFirstName("");
          setLastName("");
          setEmail("");
          setRole("User");
          setStatus("active");
          setPassword("");
          onCreated?.();
        },
        onError: (error: any) => {
          open?.({ type: "error", message: "Create failed", description: error?.message ?? "Could not create user." });
        },
      }
    );
  };

  return (
    <div className="w-full">
      <div className={cn("bg-primary text-white px-6 py-3  flex items-center justify-between")}>
        <h2 className={cn("text-white font-semibold text-base")}>Add user</h2>
        
      </div>

      <div className={cn("px-6 py-4")}>
        <form onSubmit={handleSubmit} className={cn("space-y-3")}>
          <div className={cn("grid grid-cols-2 gap-3")}>
            <div className={cn("flex", "flex-col", "gap-1.5")}>
              <Label htmlFor="firstName" className={cn("text-sm font-medium")}>
                First Name
              </Label>
              <Input id="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} required placeholder="Enter first name" />
            </div>

            <div className={cn("flex", "flex-col", "gap-1.5")}>
              <Label htmlFor="lastName" className={cn("text-sm font-medium")}>
                Last Name
              </Label>
              <Input id="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} required placeholder="Enter last name" />
            </div>
          </div>

          <div className={cn("grid grid-cols-2 gap-3")}>
            <div className={cn("flex", "flex-col", "gap-1.5")}>
              <Label htmlFor="email" className={cn("text-sm font-medium")}>
                Email
              </Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="Enter user email" />
            </div>

            <div className={cn("flex", "flex-col", "gap-1.5")}>
              <Label htmlFor="password" className={cn("text-sm font-medium")}>Password</Label>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="Enter user password" />
            </div>
          </div>

          <div className={cn("flex", "flex-col", "gap-1.5")}>
            <Label className={cn("text-sm font-medium")}>Role</Label>
            <div role="radiogroup" aria-label="Role" className={cn("flex flex-col gap-1.5")}>
              {ROLE_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  htmlFor={`role-${option.value}`}
                  className={cn(
                    "flex items-center gap-2 text-sm cursor-pointer"
                  )}
                >
                  <input
                    id={`role-${option.value}`}
                    type="radio"
                    name="role"
                    value={option.value}
                    checked={role === option.value}
                    onChange={() => setRole(option.value)}
                    className={cn("h-4 w-4 accent-primary")}
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </div>

          <div className={cn("flex", "flex-col", "gap-1.5")}>
            <Label className={cn("text-sm font-medium")}>Status</Label>
            <div role="radiogroup" aria-label="Status" className={cn("flex flex-col gap-1.5")}>
              {STATUS_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  htmlFor={`status-${option.value}`}
                  className={cn(
                    "flex items-center gap-2 text-sm cursor-pointer"
                  )}
                >
                  <input
                    id={`status-${option.value}`}
                    type="radio"
                    name="status"
                    value={option.value}
                    checked={status === option.value}
                    onChange={() => setStatus(option.value)}
                    className={cn("h-4 w-4 accent-primary")}
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </div>

          <DialogFooter className={cn("pt-2 flex justify-end gap-2")}>
            <SheetClose asChild>
              <Button type="button" variant="outline" size="sm">
                Cancel
              </Button>
            </SheetClose>
            <Button type="submit" size="sm" className={cn("bg-primary text-white")} disabled={mutation.isPending}>
              {mutation.isPending ? "Creating..." : "Create user"}
            </Button>
          </DialogFooter>
        </form>
      </div>
    </div>
  );
};

AddUserForm.displayName = "AddUserForm";