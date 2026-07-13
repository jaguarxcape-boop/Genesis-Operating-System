<?php
	include_once("../connections/connection.php");	
	
		
	$listquery = mysql_query("SELECT concat(t1.lname,' ', t1.fname, ' ', IFNULL(t1.mname,' '))as sname, t2.userid, t1.staffid
							from schoolinfo.staff_tb as t1
							left JOIN schoolinfo.system_user as t2 on t2.staffid = t1.staffid
							WHERE t1.transfer = 0 ");
?>


<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>staff</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
   
                                                <td width="79%" class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="4" style="padding:1%;">EDIT USSER DETAILS</td> </tr>
                                                            <tr>
                                                              <td colspan="4" style="color:#09C; font-weight:bold;">
                             Staff list</td> 
                                                      </tr>                                                       
      <form name="frm" action="individual_ad_subj.php" method="post">
      	  <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:18px">
        <td width="11%">No.</td> 
        <td width="20%">USER ID</td> 
        <td width="44%"> STAFF NAME</td>
        <td width="25%">&nbsp;</td>
          </tr>
	  <?php
	  	$num = 1;
	  	while($rowlist = mysql_fetch_array($listquery))
		{
			if($num%2 ==1)
			{	
	  ?>
      <tr style="background-color:#DDD">
        <td><?php  echo $num;?></td> 
        <td> <?php echo $rowlist['userid']; 
			$is_staff = $rowlist['staffid']
		?>
        	<input type="hidden" name="staffid[]" value="<?php echo $is_staff; ?>" />
         </td> 
        <td>  <?php echo $rowlist['sname']; ?></td>
        <td>
        	<?php
        	echo  "<a href='reset_pass.php?staffid=$is_staff'>";
			echo "Reset Password";
			echo "</a>";
			echo "&nbsp;&nbsp;&nbsp;";
			echo  "<a href='ch_lev1.php?staffid=$is_staff'>";
			echo "Change Level";
			echo "</a>";
			
			?>
        	
        </td>
        </tr>
         <?php
			}
			if($num%2 ==0)
			{	
	  ?>
      <tr style="background-color:#AAA">
        <td><?php  echo $num;?></td> 
        <td> <?php echo $rowlist['userid']; 
				$is_staff = $rowlist['staffid']
			?>
        	<input type="hidden" name="staffid[]" value="<?php echo $is_staff; ?>" />
         </td> 
        <td>  <?php echo $rowlist['sname']; ?></td>
        <td>
        		<?php
        	echo  "<a href='reset_pass.php?staffid=$is_staff'>";
			echo "Reset Password";
			echo "</a>";
			echo "&nbsp;&nbsp;&nbsp;";
			echo  "<a href='ch_lev1.php?staffid=$is_staff'>";
			echo "Change Level";
			echo "</a>";
			
			?>

        
        </td>
        </tr>
         <?php
			}
		 	$num ++;
		}
		 ?>
          
   
                                    <tr id='bgg'>
                                                              <td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                              
                                                              <td colspan="2"></td></tr>
       </form>
                                                          
                                                    </table>
  
                                                </td>

                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>