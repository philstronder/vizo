import { LoginForm } from "@/components/auth/LoginForm";

type Props = {
  params: Promise<Record<string, string>>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};
// export default async function LoginPage({ searchParams }: PageProps<"/login">) {
export default async function LoginPage({ searchParams }: Props) {
  const { next } = await searchParams;
  return <LoginForm next={typeof next === "string" ? next : undefined} />;
}
