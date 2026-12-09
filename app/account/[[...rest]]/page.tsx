import { Heading } from "@d20/ui/typography/heading"
import { SignInButton } from "@/components/nav/sign-in-button"
import { auth } from "@clerk/nextjs/server"
import { Button } from "@d20/ui/button"
import { Card, CardContent } from "@d20/ui/card"
import { Container } from "@d20/ui/container"
import { AccountProfile } from "./components/account-profile"

export default async function AccountPage() {
  const { userId } = await auth()

  if (!userId) {
    return (
      <Container>
        <div className="py-16">
          <Card className="max-w-xl mx-auto">
            <CardContent className="flex flex-col items-center gap-6 py-16">
              <div className="text-center space-y-2">
                <Heading variant="h2">Sign in to Access Your Account</Heading>
                <p className="text-white/60">Create an account or sign in to manage your profile</p>
              </div>
              <SignInButton>
                <Button size="lg">Sign in to Continue</Button>
              </SignInButton>
            </CardContent>
          </Card>
        </div>
      </Container>
    )
  }

  return (
    <Container>
      <div className="py-16">
        <AccountProfile />
      </div>
    </Container>
  )
}
