import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { LabelInput, Notice, SelectField, useAction } from "../components/ui/feedback";
import { api } from "../lib/api";
import { roleHome, session, useAuthUser } from "../lib/session";

function AuthCard({title,sub,children}:{title:string;sub:string;children:ReactNode}){
  return <Card className="mx-auto mt-8 max-w-md p-7"><p className="text-xs font-bold uppercase tracking-widest text-wine">Metro Shoes</p><h1 className="mt-3 text-3xl">{title}</h1><p className="mt-2 text-sm leading-6 text-stone-600">{sub}</p><div className="mt-7">{children}</div></Card>;
}
export function LoginPage(){
  const nav=useNavigate();const location=useLocation();
  const [email,setEmail]=useState("");const [password,setPassword]=useState("");
  const action=useAction();
  async function submit(e:FormEvent){e.preventDefault();await action.run(async()=>{
    const user=await api.login(email,password);session.save(user);
    const next=(location.state as {next?:string}|null)?.next;
    nav(user.role===1 && next?.startsWith("/") && !next.startsWith("/staff") && !next.startsWith("/admin") ? next : roleHome(user),{replace:true});
  });}
  return <AuthCard title="Welcome back" sub="Sign in to your Metro Shoes account. Staff and administrators are directed to their own workspace."><form className="space-y-4" onSubmit={submit}>
    <LabelInput label="Email address" type="email" value={email} change={setEmail}/><LabelInput label="Password" type="password" value={password} change={setPassword}/>
    <Notice error={action.error}/><Button className="w-full" disabled={action.busy}>{action.busy?"Signing in…":"Sign in"}</Button>
    <Link to="/forgot-password" className="block text-center text-sm text-wine underline">Forgot password?</Link><p className="text-center text-sm">New to Metro Shoes? <Link to="/signup" className="font-semibold text-wine underline">Create account</Link></p>
  </form></AuthCard>;
}
export function SignUpPage(){
  const nav=useNavigate();const [f,setF]=useState({fullName:"",email:"",mobile:"+923",password:"",region:"Pakistan"});const [confirm,setConfirm]=useState("");const action=useAction();const [validation,setValidation]=useState("");
  async function submit(e:FormEvent){e.preventDefault();setValidation("");if(f.password!==confirm){setValidation("Passwords do not match.");return;}await action.run(async()=>{const u=await api.register(f);session.save(u);nav("/verify-email",{replace:true});});}
  return <AuthCard title="Create your account" sub="Register as a customer and verify your email before checkout."><form className="space-y-4" onSubmit={submit}>
    <LabelInput label="Full name" value={f.fullName} change={v=>setF({...f,fullName:v})}/><LabelInput label="Email address" type="email" value={f.email} change={v=>setF({...f,email:v})}/>
    <SelectField label="Region" value={f.region} change={v=>setF({...f,region:v,mobile:v==="Pakistan"?"+923":"+447"})} options={["Pakistan","United Kingdom"]}/><LabelInput label="Mobile number" value={f.mobile} change={v=>setF({...f,mobile:v})}/>
    <LabelInput label="Password" type="password" value={f.password} change={v=>setF({...f,password:v})}/><LabelInput label="Confirm password" type="password" value={confirm} change={setConfirm}/>
    <p className="text-xs text-stone-600">At least eight characters with upper case, lower case and a number.</p><Notice error={validation||action.error}/><Button className="w-full" disabled={action.busy}>Create account</Button><p className="text-center text-sm">Already registered? <Link to="/login" className="text-wine underline">Sign in</Link></p>
  </form></AuthCard>;
}
export function VerifyEmailPage(){
  const user=useAuthUser();const [params]=useSearchParams();const nav=useNavigate();const [token,setToken]=useState(params.get("token")||user?.developmentToken||"");const action=useAction();
  async function verify(){await action.run(async()=>{await api.verify(token);if(session.user()){session.save(await api.me());nav("/account",{replace:true})}else nav("/login",{replace:true});});}
  return <AuthCard title={user?.emailVerified?"Email verified":"Verify your email"} sub="Use your verification link to activate checkout. A local demonstration token is available when running in development.">
    <div className="space-y-4"><Notice error={action.error} message={action.message}/>{user?.emailVerified?<Button asChild><Link to="/account">Continue to account</Link></Button>:<><LabelInput label="Verification token" value={token} change={setToken}/><Button className="w-full" disabled={action.busy||!token} onClick={()=>void verify()}>Verify email</Button>{user&&<Button variant="outline" className="w-full" disabled={action.busy} onClick={()=>void action.run(async()=>{const r=await api.resend();if(r.developmentToken)setToken(r.developmentToken)},"Verification link requested.")}>Resend verification</Button>}</>}</div>
  </AuthCard>;
}
export function ForgotPasswordPage(){
  const [email,setEmail]=useState("");const [token,setToken]=useState("");const action=useAction();
  return <AuthCard title="Reset your password" sub="A password-reset link expires after 30 minutes."><form className="space-y-4" onSubmit={e=>{e.preventDefault();void action.run(async()=>{const r=await api.passwordReset(email);setToken(r.developmentToken||"");}, "If an account exists, a reset link has been issued.");}}><LabelInput label="Email address" type="email" value={email} change={setEmail}/><Notice error={action.error} message={action.message}/><Button className="w-full" disabled={action.busy}>Request reset link</Button>{token&&<Button asChild variant="outline" className="w-full"><Link to={`/reset-password?token=${encodeURIComponent(token)}`}>Open local reset link</Link></Button>}<Link to="/login" className="text-sm text-wine underline">Back to sign in</Link></form></AuthCard>;
}
export function ResetPasswordPage(){
  const [params]=useSearchParams();const [token,setToken]=useState(params.get("token")||"");const [password,setPassword]=useState("");const [confirm,setConfirm]=useState("");const action=useAction();const nav=useNavigate();
  return <AuthCard title="Choose a new password" sub="Use the secure reset token and choose a strong password."><form className="space-y-4" onSubmit={e=>{e.preventDefault();void action.run(async()=>{if(password!==confirm)throw Error("Passwords do not match.");await api.resetPassword(token,password);session.clear();nav("/login",{replace:true});});}}><LabelInput label="Reset token" value={token} change={setToken}/><LabelInput label="New password" type="password" value={password} change={setPassword}/><LabelInput label="Confirm password" type="password" value={confirm} change={setConfirm}/><Notice error={action.error}/><Button disabled={action.busy} className="w-full">Update password</Button><Link className="text-sm text-wine underline" to="/forgot-password">Request a new link</Link></form></AuthCard>;
}
