import { useNavigate } from "react-router-dom";
import HelpButton from "./HelpButton";

export default function AuthLayout({ image, badge, headline, subtext, showBack, children }) {
  const navigate = useNavigate();
  return (
    <div className="split">
      <div className="hero" style={{ backgroundImage: `url(${image})` }}>
        <div className="hero-text">
          <span className="badge">{badge}</span>
          <h1>{headline}</h1>
          {subtext && <p>{subtext}</p>}
        </div>
      </div>
      <div className="panel">
        <div className="panel-inner">
          {showBack && <button className="back" onClick={() => navigate(-1)}>‹ Back</button>}
          <div className="brand">
            <img alt="" className="logo size-10 rounded-xl object-cover" src="/images/bisita-ormoc-logo.png" />
            <span><b>Bisita</b> Ormoc</span>
          </div>
          {children}
        </div>
        <HelpButton />
      </div>
    </div>
  );
}
