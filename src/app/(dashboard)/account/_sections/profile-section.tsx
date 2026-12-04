'use client';

import { Controller, useForm } from 'react-hook-form';
import { ExternalLinkIcon, SaveIcon } from 'lucide-react';
import { arktypeResolver } from '@hookform/resolvers/arktype';
import { toast } from 'sonner';
import { type } from 'arktype';
import { useQueryClient } from '@tanstack/react-query';

import Link from 'next/link';

import {
  Field,
  FieldContent,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
  FieldSet,
} from '@/components/ui/field';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { authClient } from '@/server/auth/client';
import { useSession } from '@/components/providers/session-provider';
import { useTRPC } from '@/trpc/react';

import type { SubmitEventHandler } from 'react';

const UpdateUserFormSchema = type({
  department: 'string | undefined',
  displayUsername: 'string | undefined',
  firstName: 'string | undefined',
  lastName: 'string | undefined',
  phoneNumber: 'string | undefined',
  studentId: 'string | undefined',
});
type UpdateUserFormSchema = typeof UpdateUserFormSchema.infer;

export function ProfileSection() {
  const { user } = useSession();
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const form = useForm<UpdateUserFormSchema>({
    defaultValues: {
      department: user.department ?? '',
      displayUsername: user.displayUsername ?? undefined,
      firstName: user.firstName ?? '',
      lastName: user.lastName ?? '',
      phoneNumber: user.phoneNumber ?? '',
      studentId: user.studentId ?? '',
    },
    resolver: arktypeResolver(UpdateUserFormSchema),
  });

  const handleSubmit = form.handleSubmit(async (data) => {
    const name = [data.firstName, data.lastName]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(' ');
    const cleanOptional = (value: string | undefined) => value?.trim() || null;
    const phoneNumber = cleanOptional(data.phoneNumber);

    if (phoneNumber !== (user.phoneNumber ?? null)) {
      const phoneResult = await fetch('/api/user/phone-number', {
        body: JSON.stringify({ phoneNumber }),
        headers: { 'content-type': 'application/json' },
        method: 'PATCH',
      });

      if (!phoneResult.ok) {
        toast.error('更新電話號碼時發生錯誤');
        return;
      }
    }

    const result = await authClient.updateUser({
      department: cleanOptional(data.department),
      displayUsername: cleanOptional(data.displayUsername),
      firstName: cleanOptional(data.firstName),
      lastName: cleanOptional(data.lastName),
      name: name || user.name,
      studentId: cleanOptional(data.studentId),
    });

    if (result.error) {
      toast.error('更新個人檔案時發生錯誤', {
        description: result.error.message,
      });
      return;
    }

    await queryClient.invalidateQueries({
      queryKey: trpc.users.list.infiniteQueryKey(),
    });
    toast.success('個人檔案更新成功');
  });

  const onSubmit: SubmitEventHandler<HTMLFormElement> = (event) =>
    void handleSubmit(event);

  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">個人檔案</h2>

      <p className="text-muted-foreground">管理你的個人資料與頭像</p>

      <form onSubmit={onSubmit}>
        <FieldSet className="my-8">
          <FieldGroup>
            <Field orientation="vertical">
              <FieldLabel>使用者頭像</FieldLabel>

              <FieldContent className="flex-row gap-8 py-4">
                <Avatar className="size-24">
                  <AvatarImage
                    draggable={false}
                    src={`/api/user/${user.id}/image`}
                  />

                  <AvatarFallback>{user.name[0]}</AvatarFallback>
                </Avatar>

                <div className="flex flex-col items-start justify-center gap-2">
                  在 Gravatar 上變更你的使用者頭像
                  <Link
                    className={buttonVariants({ variant: 'outline' })}
                    href="https://gravatar.com/profile/avatars"
                    referrerPolicy="no-referrer"
                    target="_blank"
                  >
                    前往 Gravatar
                    <ExternalLinkIcon />
                  </Link>
                </div>
              </FieldContent>
            </Field>
          </FieldGroup>

          <FieldSeparator />

          <FieldGroup>
            <Field data-disabled>
              <FieldLabel>帳號名稱</FieldLabel>

              <Input
                autoComplete="username"
                data-1p-ignore
                disabled
                readOnly
                type="text"
                value={user.name}
              />
            </Field>

            <Field data-disabled>
              <FieldLabel>電子郵件</FieldLabel>

              <Input
                autoComplete="username"
                data-1p-ignore
                disabled
                readOnly
                type="text"
                value={user.email}
              />
            </Field>

            <Controller
              control={form.control}
              name="firstName"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>名字</FieldLabel>
                  <Input
                    aria-invalid={fieldState.invalid}
                    autoComplete="given-name"
                    disabled={form.formState.isSubmitting}
                    id={field.name}
                    {...field}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="lastName"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>姓氏</FieldLabel>
                  <Input
                    aria-invalid={fieldState.invalid}
                    autoComplete="family-name"
                    disabled={form.formState.isSubmitting}
                    id={field.name}
                    {...field}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="studentId"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>學號</FieldLabel>
                  <Input
                    aria-invalid={fieldState.invalid}
                    autoComplete="off"
                    disabled={form.formState.isSubmitting}
                    id={field.name}
                    {...field}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="department"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>班級／系所</FieldLabel>
                  <Input
                    aria-invalid={fieldState.invalid}
                    autoComplete="organization"
                    disabled={form.formState.isSubmitting}
                    id={field.name}
                    {...field}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="phoneNumber"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor={field.name}>電話號碼</FieldLabel>
                  <Input
                    aria-invalid={fieldState.invalid}
                    autoComplete="tel"
                    disabled={form.formState.isSubmitting}
                    id={field.name}
                    type="tel"
                    {...field}
                  />
                  <p className="text-muted-foreground text-xs">
                    電話號碼目前不會透過簡訊驗證。
                  </p>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="displayUsername"
              render={({ field, fieldState }) => (
                <Field
                  data-disabled={form.formState.isSubmitting}
                  data-invalid={fieldState.invalid}
                >
                  <FieldLabel htmlFor={field.name}>顯示名稱</FieldLabel>

                  <Input
                    aria-invalid={fieldState.invalid}
                    autoComplete="name"
                    data-1p-ignore
                    disabled={form.formState.isSubmitting}
                    id={field.name}
                    placeholder="王小明"
                    type="text"
                    {...field}
                  />

                  {fieldState.invalid && (
                    <FieldError errors={[fieldState.error]} />
                  )}
                </Field>
              )}
            />
          </FieldGroup>

          <FieldGroup>
            <Field orientation="horizontal">
              <Button type="submit">
                {form.formState.isSubmitting ? <Spinner /> : <SaveIcon />}
                儲存
              </Button>
            </Field>
          </FieldGroup>
        </FieldSet>
      </form>
    </section>
  );
}
