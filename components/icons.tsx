interface IconProps {
  size?: number | string;
  color?: string;
}

export function IconHome({ size = 24, color = "currentColor" }: IconProps) {
  return (
    <svg viewBox="0 0 576 512" width={size} height={size} fill={color}>
      <path d="M280.37 148.26L96 300.11V464a16 16 0 0 0 16 16h112a16 16 0 0 0 16-16v-96a16 16 0 0 1 16-16h64a16 16 0 0 1 16 16v96a16 16 0 0 0 16 16h112a16 16 0 0 0 16-16V300l-184.37-151.8a16 16 0 0 0-19.63 0z" />
      <path d="M280.37 148.26L96 300.11V464a16 16 0 0 0 16 16h112a16 16 0 0 0 16-16v-96a16 16 0 0 1 16-16h64a16 16 0 0 1 16 16v96a16 16 0 0 0 16 16h112a16 16 0 0 0 16-16V300l-184.37-151.8a16 16 0 0 0-19.63 0zm86.15 36.28L576 350.32V464a16 16 0 0 1-16 16h-80a16 16 0 0 1-16-16v-112a16 16 0 0 0-16-16H288a16 16 0 0 0-16 16v112a16 16 0 0 1-16 16h-80a16 16 0 0 1-16-16V350.32L209.48 184.54a16 16 0 0 0-19.63 0L96 268.05V48A16 16 0 0 1 112 32h64a16 16 0 0 1 16 16v96a16 16 0 0 0 16 16h64a16 16 0 0 0 16-16V48a16 16 0 0 1 16-16h80a16 16 0 0 1 16 16v96a16 16 0 0 0 16 16h64a16 16 0 0 0 16-16V48a16 16 0 0 1 16-16h64a16 16 0 0 1 16 16v173.71z" />
    </svg>
  );
}

export function IconMapMarker({ size = 24, color = "currentColor" }: IconProps) {
  return (
    <svg viewBox="0 0 384 512" width={size} height={size} fill={color}>
      <path d="M172.268 501.67C26.97 291.031 0 269.508 0 192 0 85.961 85.961 0 192 0s192 85.961 192 192c0 77.508-26.97 99.031-172.268 309.67-9.535 13.774-29.93 13.773-39.464 0zM192 272c44.183 0 80-35.817 80-80s-35.817-80-80-80-80 35.817-80 80 35.817 80 80 80z" />
    </svg>
  );
}

export function IconPlus({ size = 24, color = "currentColor" }: IconProps) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} fill={color}>
      <path d="M256 8C119 8 8 119 8 256s111 248 248 248 248-111 248-248S393 8 256 8zm144 276c0 6.6-5.4 12-12 12h-92v92c0 6.6-5.4 12-12 12h-56c-6.6 0-12-5.4-12-12v-92h-92c-6.6 0-12-5.4-12-12v-56c0-6.6 5.4-12 12-12h92v-92c0-6.6 5.4-12 12-12h56c6.6 0 12 5.4 12 12v92h92c6.6 0 12 5.4 12 12v56z" />
    </svg>
  );
}

export function IconUser({ size = 24, color = "currentColor" }: IconProps) {
  return (
    <svg viewBox="0 0 448 512" width={size} height={size} fill={color}>
      <path d="M224 256A112 112 0 1 0 224 32a112 112 0 0 0 0 224zm96 32H128a128 128 0 0 0-128 128v32a32 32 0 0 0 32 32h384a32 32 0 0 0 32-32v-32a128 128 0 0 0-128-128z" />
    </svg>
  );
}

export function IconHeart({ size = 24, color = "currentColor" }: IconProps) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} fill={color}>
      <path d="M462.3 62.6C407.5 15.9 326 24.3 275.7 76.2L256 96.5l-19.7-20.3C186.1 24.3 104.5 15.9 49.7 62.6c-62.4 53.4-70.8 145.7-19.9 208.9l190.4 196.4c22.6 23.3 59.5 23.3 82.1 0l190.4-196.4c50.8-63.2 42.5-155.5-19.9-208.9z" />
    </svg>
  );
}

export function IconCarrot({ size = 24, color = "currentColor" }: IconProps) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} fill={color}>
      <path d="M298.2 156.6c-52.7 25.7-114.5 10.5-144.7-34.4l-1.2 1.4c-20.3-45.6-9.6-99.9 24.1-135.1L302.6 6.6c8.8-7.9 22.3-6.6 29.6 2.9 23.4 30.4 28.7 70.7 16.2 105.6l-50 41.4zm175.3 31.2L304.4 271.6c-24.7 20.4-33.3 53.7-22.2 82.7l7.7 20.1c6.3 16.4-1.5 35-17.9 41.3l-26.6 10.2c-17.1 6.6-36.5-1.5-43-18.1l-7-17.8c-9.6-24.4-30.5-42.6-55.8-49.3l-20-5.3c-38.8-10.3-79.7 7.9-96.3 45.8l-8.7 19.9c-3 6.8 7 12.9 13.4 8.2l27.4-20.2c3.1-2.3 7.5-.2 7.8 3.1l.9 8.8c.4 4.5-3.1 8.4-7.6 8.7l-28 2.1c-8.2.6-15.5-5.4-16.1-13.6l-.8-12.8c-.2-3.3-4.3-4.9-6.9-2.7l-24.2 20.2c-4.2 3.5-10.6 1.6-11.9-3.4l-7.1-28.1c-1.9-7.5 2.6-15.1 10.1-17.1l24.8-6.5c3.6-.9 7.4 1.6 8.2 5.2l2.7 11.8c.7 3.1 5.1 3.9 7 1.3l22.6-29.9c1.9-2.5 5.6-3.3 8-1.7l10.5 7.1c6.3 4.3 15.2 1.1 19.7-6.7l14.2-24.7c3.7-6.4.1-14.6-7.3-16.5l-17.5-4.6c-3.9-1-5.5-5.7-2.8-8.8l9.3-10.6c2.4-2.8 6.3-3.8 9.8-2.5l22.4 8.5c15.1 5.7 30.4-7.2 28.5-22.9l-2.5-19.8c-.5-4.1 3.2-7.5 7.2-6.9l33.6 5.1c9.1 1.4 17.9-4.1 20.9-12.8l1.5-4.2c3.4-9.4-3.4-19.3-13.3-19.6l-16-5.9c-4.6-1.7-7.4-6.5-6.6-11.3l1.8-11.2c2.3-14.6 14.7-25.8 29.4-26.3 14.2-.4 26.7 8.4 30.6 21.9l4.6 15.8c1.4 4.8 7.1 6.7 11.1 3.7l26-22.2c3.6-3.1 9-.7 9.8 3.7l4.2 23.2c1.4 7.8-2 15.6-8.3 19.8-19.1 12.8-41.1 18.1-62.9 15.9l-1.8-.2c-5.1-.5-8.7 4.3-7 9.1l2 6c1.4 4.1-.3 8.5-4.1 10.5L160.6 338c-6 3.2-13.6.2-16-6.2l-8.6-22.6c-4.7-12.3-16-20.6-29-21.1l-12.5-.5c-8.9-.4-16.3 6.1-16.8 15l-.9 16.9c-.3 7.8-7.1 13.7-14.9 13L31.3 330C13 328.5 0 313 0 294.7L0 104c0-13.3 10.7-24 24-24h288c13.3 0 24 10.7 24 24 0 10.6-2.4 20.6-6.7 29.5l48.9 61c9.8 12.2 11.6 29.2 4.6 43.1z" />
    </svg>
  );
}

export function IconExclamation({ size = 24, color = "currentColor" }: IconProps) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} fill={color}>
      <path d="M504 256c0 136.997-111.043 248-248 248S8 392.997 8 256C8 119.083 119.043 8 256 8s248 111.083 248 248zm-248 50c-25.405 0-46 20.595-46 46s20.595 46 46 46 46-20.595 46-46-20.595-46-46-46zm-43.673-165.346l7.418 136c.347 6.364 5.609 11.346 11.982 11.346h48.546c6.373 0 11.635-4.982 11.982-11.346l7.418-136c.375-6.874-5.098-12.654-11.982-12.654h-63.383c-6.884 0-12.356 5.78-11.981 12.654z" />
    </svg>
  );
}

export function IconLogout({ size = 24, color = "currentColor" }: IconProps) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} fill={color}>
      <path d="M497 273L329 441c-15 15-41 4.5-41-17v-96H152c-13.3 0-24-10.7-24-24v-96c0-13.3 10.7-24 24-24h136V88c0-21.4 25.9-32 41-17l168 168c9.3 9.4 9.3 24.6 0 34zM192 436v-40c0-6.6-5.4-12-12-12H96c-17.7 0-32-14.3-32-32V160c0-17.7 14.3-32 32-32h84c6.6 0 12-5.4 12-12V76c0-6.6-5.4-12-12-12H96c-53 0-96 43-96 96v192c0 53 43 96 96 96h84c6.6 0 12-5.4 12-12z" />
    </svg>
  );
}

export function IconCheck({ size = 24, color = "currentColor" }: IconProps) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} fill={color}>
      <path d="M173.898 439.404l-166.4-166.4c-9.997-9.997-9.997-26.206 0-36.204l36.203-36.204c9.997-9.997 26.206-9.997 36.204 0L192 312.69 432.095 72.596c9.997-9.997 26.206-9.997 36.204 0l36.203 36.204c9.997 9.997 9.997 26.206 0 36.204l-294.4 294.401c-9.998 9.997-26.207 9.997-36.204-.001z" />
    </svg>
  );
}

export function IconSun({ size = 24, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="5" />
      <line x1="12" y1="1" x2="12" y2="3" />
      <line x1="12" y1="21" x2="12" y2="23" />
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
      <line x1="1" y1="12" x2="3" y2="12" />
      <line x1="21" y1="12" x2="23" y2="12" />
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
    </svg>
  );
}

export function IconMoon({ size = 24, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}

export function IconTrash({ size = 24, color = "currentColor" }: IconProps) {
  return (
    <svg viewBox="0 0 448 512" width={size} height={size} fill={color}>
      <path d="M32 464a48 48 0 0 0 48 48h288a48 48 0 0 0 48-48V128H32zm272-256a16 16 0 0 1 32 0v224a16 16 0 0 1-32 0zm-96 0a16 16 0 0 1 32 0v224a16 16 0 0 1-32 0zm-96 0a16 16 0 0 1 32 0v224a16 16 0 0 1-32 0zM432 32H312l-9.4-18.7A24 24 0 0 0 281.1 0H166.8a23.7 23.7 0 0 0-21.4 13.3L136 32H16A16 16 0 0 0 0 48v32a16 16 0 0 0 16 16h416a16 16 0 0 0 16-16V48a16 16 0 0 0-16-16z" />
    </svg>
  );
}

export function IconSearch({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 512 512"
      width={size}
      height={size}
      fill="currentColor"
      color={color}
    >
      <path d="M505 442.7L405.3 343c-4.5-4.5-10.6-7-17-7H372c27.6-35.3 44-79.7 44-128C416 93.1 322.9 0 208 0S0 93.1 0 208s93.1 208 208 208c48.3 0 92.7-16.4 128-44v16.3c0 6.4 2.5 12.5 7 17l99.7 99.7c9.4 9.4 24.6 9.4 33.9 0l28.3-28.3c9.4-9.4 9.4-24.6.1-34zM208 336c-70.7 0-128-57.2-128-128 0-70.7 57.2-128 128-128 70.7 0 128 57.2 128 128 0 70.7-57.2 128-128 128z" />
    </svg>
  );
}

export function IconX({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 352 512"
      width={size}
      height={size}
      fill="currentColor"
      color={color}
    >
      <path d="M242.72 256l100.07-100.07c12.28-12.28 12.28-32.19 0-44.48l-22.24-22.24c-12.28-12.28-32.19-12.28-44.48 0L176 189.28 75.93 89.21c-12.28-12.28-32.19-12.28-44.48 0L9.21 111.45c-12.28 12.28-12.28 32.19 0 44.48L109.28 256 9.21 356.07c-12.28 12.28-12.28 32.19 0 44.48l22.24 22.24c12.28 12.28 32.19 12.28 44.48 0L176 322.72l100.07 100.07c12.28 12.28 32.19 12.28 44.48 0l22.24-22.24c12.28-12.28 12.28-32.19 0-44.48L242.72 256z" />
    </svg>
  );
}

export function IconLink({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 512 512"
      width={size}
      height={size}
      fill="currentColor"
      color={color}
    >
      <path d="M326.612 185.391c59.747 59.809 58.927 155.698.36 214.59-.11.12-.24.25-.36.37l-67.2 67.2c-59.27 59.27-155.699 59.262-214.96 0-59.27-59.26-59.27-155.7 0-214.96l37.106-37.106c9.84-9.84 26.786-3.3 27.294 10.606.648 17.722 3.826 35.527 9.69 52.721 1.986 5.822.567 12.262-3.783 16.612l-13.087 13.087c-28.026 28.026-28.905 73.66-1.155 101.96 28.024 28.579 74.086 28.749 102.325.51l67.2-67.19c28.225-28.225 28.012-74.163.465-102.359l-19.11-19.11c-9.843-9.843-7.239-25.624 5.367-31.821 11.172-5.185 23.706-8.853 36.36-11.116 13.801-2.465 28.101 6.782 29.084 20.761 1.443 20.489 6.725 40.098 15.255 58.409 1.003 2.149 1.295 4.521.683 6.866-.103.398-.207.798-.322 1.195zM500.547-14.453c-53.61-53.61-140.549-53.611-194.16 0l-67.199 67.2c-53.26 53.267-53.443 139.543-.409 192.998l10.201 10.201 42.048-42.048-10.201-10.201c-27.927-27.928-28.39-72.395.099-100.888l67.199-67.2c27.927-27.927 72.395-28.39 100.888-.099 28.098 28.097 28.234 73.42.456 101.43l-31.606 31.606c9.667-3.118 19.846-5.288 30.407-6.381 10.664-.897 21.97 2.37 28.382 11.993 7.179 10.764 9.982 23.765 8.543 36.44-1.521 13.053-6.414 25.57-14.327 36.202-.438.416-1.079 1.016-1.873 1.766l-26.578 26.578c46.111.712 91.926-17.044 124.833-49.944 53.438-53.439 53.61-140.379 0-193.99l-1.582-1.582z" />
    </svg>
  );
}

export function IconList({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 512 512"
      width={size}
      height={size}
      fill="currentColor"
      color={color}
    >
      <path d="M80 368H16a16 16 0 0 0-16 16v64a16 16 0 0 0 16 16h64a16 16 0 0 0 16-16v-64a16 16 0 0 0-16-16zm0-320H16A16 16 0 0 0 0 64v64a16 16 0 0 0 16 16h64a16 16 0 0 0 16-16V64a16 16 0 0 0-16-16zm0 160H16a16 16 0 0 0-16 16v64a16 16 0 0 0 16 16h64a16 16 0 0 0 16-16v-64a16 16 0 0 0-16-16zM512 64a32 32 0 0 0-32-32H160a32 32 0 0 0-32 32v192a32 32 0 0 0 32 32h320a32 32 0 0 0 32-32zm-32 256H160a32 32 0 0 0-32 32v96a32 32 0 0 0 32 32h320a32 32 0 0 0 32-32v-96a32 32 0 0 0-32-32z" />
    </svg>
  );
}

export function IconComment({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 512 512"
      width={size}
      height={size}
      fill="currentColor"
      color={color}
    >
      <path d="M256 32C114.6 32 0 125.1 0 240c0 49.6 21.4 95 57 130.7C44.5 421.1 2.7 466 2.2 466.5c-2.2 2.3-2.8 5.7-1.5 8.7S4.8 480 8 480c66.3 0 116-31.8 140.6-51.4 32.7 12.3 69 19.4 107.4 19.4 141.4 0 256-93.1 256-208S397.4 32 256 32z" />
    </svg>
  );
}

export function IconBell({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 448 512"
      width={size}
      height={size}
      fill="currentColor"
      color={color}
    >
      <path d="M224 512c35.32 0 63.97-28.65 63.97-64H160.03c0 35.35 28.65 64 63.97 64zm215.39-149.71c-19.32-20.76-55.47-51.99-55.47-154.29 0-77.7-54.48-139.9-127.94-155.16V32c0-17.67-14.32-32-31.98-32s-31.98 14.33-31.98 32v20.84C118.56 68.1 64.08 130.3 64.08 208c0 102.3-36.15 133.53-55.47 154.29-6 6.45-8.66 14.16-8.61 21.71.11 16.45 13.32 32 32.07 32h383.86c18.75 0 31.96-15.55 32.07-32 .05-7.55-2.61-15.26-8.61-21.71z" />
    </svg>
  );
}

export function IconCamera({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 512 512"
      width={size}
      height={size}
      fill="currentColor"
      color={color}
    >
      <path d="M512 144v288c0 26.5-21.5 48-48 48H48c-26.5 0-48-21.5-48-48V144c0-26.5 21.5-48 48-48h88l12.3-32.9c7-18.7 24.9-31.1 44.9-31.1h125.5c20 0 37.9 12.4 44.9 31.1L376 96h88c26.5 0 48 21.5 48 48zM376 288c0 66.2-53.8 120-120 120s-120-53.8-120-120 53.8-120 120-120 120 53.8 120 120zm-32 0c0-48.5-39.5-88-88-88s-88 39.5-88 88 39.5 88 88 88 88-39.5 88-88z" />
    </svg>
  );
}

export function IconThumbsUp({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} fill={color}>
      <path d="M104 224H24c-13.255 0-24 10.745-24 24v240c0 13.255 10.745 24 24 24h80c13.255 0 24-10.745 24-24V248c0-13.255-10.745-24-24-24zM64 472c-13.255 0-24-10.745-24-24s10.745-24 24-24 24 10.745 24 24-10.745 24-24 24zM384 81.452c0 42.416-25.97 66.208-33.277 94.548h101.723c33.397 0 59.397 27.746 59.553 58.098.144 30.751-25.553 60.337-58.332 63.231 29.875 14.836 42.722 32.985 37.86 58.592-4.564 24.38-27.54 39.735-52.061 39.735h-87.234c-22.618 0-43.512-9.238-58.451-25.717l-27.609-30.499c-3.545-3.916-8.884-6.177-14.428-6.177H160V197.53c0-12.446 4.958-24.376 13.776-33.154l66.964-65.343c11.489-11.211 21.26-23.35 21.26-36.453V48c0-27.126 22.874-48 48-48 26.177 0 53.603 9.907 68.383 31.146 6.502 9.363 15.617 25.966 15.617 50.306z" />
    </svg>
  );
}

export function IconRuler({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} fill={color}>
      <rect x="1.5" y="5" width="17" height="10" rx="1.5" />
      <path
        d="M4.5 5v6 M7.5 5v6 M10.5 5v6 M13.5 5v6 M16.5 5v6"
        stroke="var(--surface, #fff)"
        strokeWidth="1.4"
        fill="none"
      />
    </svg>
  );
}

export function IconLayers({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} fill={color}>
      <polygon points="10,2 18,6.5 10,11 2,6.5" />
      <polygon points="2,10 10,14.5 18,10 18,12 10,16.5 2,12" opacity="0.85" />
      <polygon points="2,14 10,18.5 18,14" opacity="0.6" />
    </svg>
  );
}

// Outline of a closed shape, for "add zone" (polygon) actions.
export function IconPolygon({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth="1.6"
      strokeLinejoin="round"
    >
      <path d="M10 2.5 17 7v6.4L10 17.5 3 13.4V7z" />
    </svg>
  );
}

// Open path with two end points, for "add route" (polyline) actions.
export function IconPolyline({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3.5 15.5 8 9.5l4 2.5 4.5-6" />
      <circle cx="3.5" cy="15.5" r="1.6" fill={color} stroke="none" />
      <circle cx="16.5" cy="6" r="1.6" fill={color} stroke="none" />
    </svg>
  );
}

// Circle with a radius line, for "add circle" (radius) zones.
export function IconCircle({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth="1.6"
      strokeLinecap="round"
    >
      <circle cx="10" cy="10" r="7.2" />
      <path d="M10 10 15.1 4.9" />
      <circle cx="10" cy="10" r="1.2" fill={color} stroke="none" />
    </svg>
  );
}

// Map pin with a pencil, for "edit shape" actions.
export function IconPencil({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M13.2 3.3a2 2 0 0 1 2.8 2.8L6.6 15.5l-3.8 1 1-3.8z" />
      <path d="M12 4.5l3.5 3.5" />
    </svg>
  );
}

export function IconGoogle({ size = 16 }: { size?: number | string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size}>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function IconFit({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 7.5V3h4.5" />
      <path d="M17 7.5V3h-4.5" />
      <path d="M3 12.5V17h4.5" />
      <path d="M17 12.5V17h-4.5" />
    </svg>
  );
}

export function IconDirections({ size = 20, color = "currentColor" }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="4.6" cy="15.4" r="2.1" />
      <path d="M6.4 13.9c1.4-1.5 2.6-3.5 4.3-4.6a3 3 0 0 1 1.7-.5h1.4" />
      <path d="M12.2 6.4 14.9 8.8l-2.7 2.4" />
    </svg>
  );
}
