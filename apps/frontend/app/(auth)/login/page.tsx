import LoginForm from "@/components/auth/LoginForm"

export default function LoginPage() {
  return (
    <main className="flex flex-1 w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <LoginForm />
      </div>
    </main>
  )
}