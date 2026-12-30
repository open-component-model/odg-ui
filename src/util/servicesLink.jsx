import React from 'react'

import { IconButton, Tooltip } from '@mui/material'
import MonitorHeartOutlinedIcon from '@mui/icons-material/MonitorHeartOutlined'

import { SERVICES_PATH } from '../consts'


// Static link only: health status (container statuses) is expensive to compute in the backend,
// hence it is loaded on demand by the services page instead of on every page load.
const ServicesLink = () => {
  return <Tooltip title='Services (health status)'>
    <IconButton
      color='inherit'
      href={`#${SERVICES_PATH}`}
      aria-label='Services (health status)'
    >
      <MonitorHeartOutlinedIcon/>
    </IconButton>
  </Tooltip>
}
ServicesLink.displayName = 'ServicesLink'


export default ServicesLink
