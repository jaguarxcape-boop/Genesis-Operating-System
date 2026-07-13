<?php
	include_once("../connections/connection.php");	
	
	$staffno = $_GET['stff'];
	
	
	$qname = "SELECT concat(title, ' ', fname, ' ', IFNULL(mname, ' '),' ', lname) as fname
				from schoolinfo.staff_tb as t1
				where staffno = '$staffno'";
	$rsname = mysql_query($qname);
	$rwname = mysql_fetch_array($rsname);

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Student Details</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




<style type="text/css">
#container #content #left_first_table tr .main_content #mid tr td form table {
	font-weight: bold;
}
</style>
</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                    
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
      <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
  
                                                
                                    <td width="77%" class="main_content">
                                                	
                                                    
                                                    <table width="100%" border="0" class="ui-corner-all" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" style="padding:1%;">ADD STAFF PICTURE</td> </tr>
                                                            <tr>
                                                              <td style="color:#09C; font-weight:bold;">Please select the picture of staff</td> </tr>
      <tr>
       <td>                                                     
      <form name="frm2" action="staffpicconf.php" method="post" enctype="multipart/form-data" >
    <table width="100%" border="0">
 
   <tr>
  
    <td colspan="3">
    Name: <input type="text" value="<?php echo $rwname['fname']; ?>" id="disabled" disabled="disabled" size="50" />
    
     &nbsp; &nbsp;&nbsp; &nbsp;
   		Staff No.:
        <input type="text" name="regno" value="<?php  echo $staffno; ?>" disabled="disabled"  id="disabled"
     size="16"/>

    </td>
    </tr>
 <tr>
   <td width="30%" rowspan="2">&nbsp;</td>
   <td width="46%">
     <input type="hidden" name="stff" value="<?php  echo $staffno; ?>" />
     
     <input type="image" src="../image/Picture.gif"  />
     <br />
     <input type="file" name="studimage" />
     </td>
 </tr>
  <tr>
    
    <td><input type="submit" name="save" value="Add Picture" id="send" /></td>
    <td>&nbsp;</td>
  </tr>
</table>

                                
                 </form>
            </td>
        </tr>
                                                    </table>
                                                
                                                
                                                
                                              
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                </td>
                                                
                                                
                                                
                                                
                                          
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    <div id="footer_bottom"></div>
        
        
 <?php
	
	mysql_close($schoolcon);
	?>	
           </div>
			
</body>
</html>