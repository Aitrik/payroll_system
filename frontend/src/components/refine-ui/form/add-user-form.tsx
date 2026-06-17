"use client";

import { useState } from "react";
import { useCreate, useNotification } from "@refinedev/core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import { XIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type AddUserFormProps = {
  onCreated?: () => void;
};

export const AddUserForm: React.FC<AddUserFormProps> = ({ onCreated }) => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("HR Admin");
  const [status, setStatus] = useState("active");
  const [password, setPassword] = useState("");

  const { open } = useNotification();

  const { mutate: create, mutation  } = useCreate();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    create(
      {
        resource: "users",
        values: {
          name,
          email,
          role,
          status,
          password: password || undefined,
        },
      },
      {
        onSuccess: () => {
          open?.({ type: "success", message: "User created", description: "The user was created successfully." });
          setName("");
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
      <div className={cn("bg-primary text-white px-6 py-3 rounded-t-lg flex items-center justify-between")}>
        <h2 className={cn("text-white font-semibold text-base")}>Add user</h2>
        <DialogClose className="text-white opacity-90 hover:opacity-100 h-6 w-6 flex items-center justify-center">
          <XIcon className="h-4 w-4" />
        </DialogClose>
      </div>

      <div className={cn("px-6 py-4")}>
        <form onSubmit={handleSubmit} className={cn("space-y-3")}> 
          <div className={cn("flex", "flex-col", "gap-1.5")}>
            <Label htmlFor="name" className={cn("text-sm font-medium")}>
              Name
            </Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Enter user name" />
          </div>

          <div className={cn("flex", "flex-col", "gap-1.5")}>
            <Label htmlFor="email" className={cn("text-sm font-medium")}>
              Email
            </Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="Enter user email" />
          </div>

          <div className={cn("flex", "flex-col", "gap-1.5")}> 
            <Label htmlFor="role" className={cn("text-sm font-medium")}>Role</Label>
            <Select onValueChange={(val) => setRole(val)} defaultValue={role}>
              <SelectTrigger id="role" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="HR Admin">HR Admin</SelectItem>
                 <SelectItem value="Payroll Admin">Payroll Admin</SelectItem>
                <SelectItem value="Manager">Manager</SelectItem>
                <SelectItem value="Finance / Accounts">Finance / Accounts</SelectItem>
                <SelectItem value="compliance">Compliance Officer</SelectItem>
                <SelectItem value="System Administrator">System Administrator</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className={cn("flex", "flex-col", "gap-1.5")}> 
            <Label htmlFor="status" className={cn("text-sm font-medium")}>Status</Label>
            <Select onValueChange={(val) => setStatus(val)} defaultValue={status}>
              <SelectTrigger id="status" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="invited">Invited</SelectItem>
                <SelectItem value="disabled">Disabled</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className={cn("flex", "flex-col", "gap-1.5")}> 
            <Label htmlFor="password" className={cn("text-sm font-medium")}>Password</Label>
            <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="Enter user password" />
          </div>

          <DialogFooter className={cn("pt-2 flex justify-end gap-2")}>
            <DialogClose asChild>
              <Button type="button" variant="outline" size="sm">
                Cancel
              </Button>
            </DialogClose>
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
