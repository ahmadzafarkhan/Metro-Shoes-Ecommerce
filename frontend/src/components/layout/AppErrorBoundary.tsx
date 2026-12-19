import { Component, type ReactNode } from "react";
import { Button } from "../ui/button";

export class AppErrorBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false};

  static getDerivedStateFromError(){return {failed:true};}

  render(){
    if(this.state.failed)return <main className="mx-auto max-w-lg space-y-4 p-8 text-center"><h1 className="text-3xl text-wine">Something went wrong</h1><p className="text-stone-600">Reload the page to recover your session and saved cart.</p><Button onClick={()=>window.location.reload()}>Reload page</Button><Button variant="outline" onClick={()=>window.location.assign("/")}>Return home</Button></main>;
    return this.props.children;
  }
}
