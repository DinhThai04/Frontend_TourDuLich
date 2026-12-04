import Info from './Info';
import History from './History';

type ProfileTab = 'info' | 'bookings';

interface IProps {
  activeMenu: ProfileTab;
}

const AccountContent = ({ activeMenu }: IProps) => {
  switch (activeMenu) {
    case 'info':
      return <Info />;
    case 'bookings':
      return <History />;
    default:
      return <Info />;
  }
};

export default AccountContent;
