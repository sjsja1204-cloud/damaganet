import { Link } from "react-router-dom";

/** 담아가넷 이미지 로고 (client/public/logo). 크기는 쓰는 곳의 CSS 에서 높이로 지정 */
export function LogoImage({ className }) {
  return (
    <picture className={className}>
      <source srcSet="/logo/damaganet-logo-transparent.webp" type="image/webp" />
      <img src="/logo/damaganet-logo-transparent.png" alt="담아가넷" width="520" height="160" />
    </picture>
  );
}

export default function Logo({ to = "/", suffix }) {
  return (
    <Link to={to} className="logo">
      <LogoImage />
      {suffix && <b className="logo-suffix">{suffix}</b>}
    </Link>
  );
}
