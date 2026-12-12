import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export default function WorkspaceDialog({title, close, children}) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} className="workspace-dialog"
      onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close()}}>
      <div className="dialog-bar">
        <strong>{title}</strong>
        <button className="top-tool" aria-label="Close dialog" onClick={close}><X size={16}/></button>
      </div>
      <div>{children}</div>
    </dialog>
  );
}
