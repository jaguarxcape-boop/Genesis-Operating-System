<?php
	include_once("../connections/connection.php");	
	
	$qname = "SELECT signature,hid  from schoolassess.signature";
	$rsname = mysql_query($qname);
	$rwname = mysql_fetch_array($rsname);

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>stps</title>

<style type="text/css">
.me1 td{padding:1%; font-size:13px; font-weight:bold; color:#FFF; background-color:#0CC }
</style>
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
                                                    
                                                    		<tr class="me1">
                                                    		  <td class="ui-corner-top" style="padding:1%;">ADD PRINCIPAL'S SIGNATURE</td> </tr>
                                                            <tr>
                                                              <td style="color:#09C; font-weight:bold;">Please add head's signature</td> </tr>
      <tr>
       <td>                                                     
      <form name="frm2" action="head_sigcof.php" method="post" enctype="multipart/form-data" >
    <table width="100%" border="0">
 
   
 <tr>
   <td width="30%" rowspan="2">&nbsp;</td>
   <td width="46%">
    <input type="hidden" name="hid" value="<?php  echo $rwname['hid']; ?>" />
     <?php  
	 	if ($rwname['signature'] =='')
		{
		
	 ?>
     <input type="image" src="../image/Picture.gif"  />
     <?php
		}
		else
		
		{
	 ?>
     <img src="head_viewpics.php?id=<?php echo $rwname['hid'];?>" alt="Principal's signature" 
                height="150" width="150" id="pics"/>
        <?php
		}
		?>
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
                   
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>